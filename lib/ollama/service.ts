import Constants from 'expo-constants';
import { Platform } from 'react-native';

const deriveHostFromDebugger = () => {
  const debuggerHost =
    Constants.expoConfig?.hostUri ||
    // @ts-ignore - legacy field on classic manifest
    Constants.manifest?.debuggerHost ||
    // @ts-ignore - manifest v2 stores in extra
    Constants.manifest2?.extra?.expoGo?.debuggerHost;

  if (!debuggerHost) {
    return null;
  }

  const [host] = debuggerHost.split(':');
  return host;
};

const computeDefaultBaseUrl = () => {
  if (process.env.EXPO_PUBLIC_OLLAMA_BASE_URL) {
    return process.env.EXPO_PUBLIC_OLLAMA_BASE_URL;
  }

  if (Platform.OS === 'android') {
    // Android emulator uses host loopback via 10.0.2.2
    return 'http://10.0.2.2:11434';
  }

  const debuggerHost = deriveHostFromDebugger();
  if (debuggerHost) {
    return `http://${debuggerHost}:11434`;
  }

  return 'http://127.0.0.1:11434';
};

const DEFAULT_OLLAMA_BASE_URL = computeDefaultBaseUrl();

export interface OllamaModelSummary {
  name: string;
  modifiedAt?: string;
  size?: number;
  digest?: string;
  parameterSize?: string | null;
  quantizationLevel?: string | null;
}

export interface LessonGenerationResult {
  lessonPlan: string;
  resources: any[];
}

export interface LessonGenerationInput {
  model: string;
  teacherPrompt: string;
  learningObjectives: string;
  durationMinutes?: string;
  standards?: string;
}

export type QuestionType = 
  | 'multiple_choice' 
  | 'true_false' 
  | 'short_answer' 
  | 'essay' 
  | 'fill_in_blank' 
  | 'matching' 
  | 'ordering';

export interface QuizQuestion {
  type: QuestionType;
  question: string;
  options?: string[]; // For multiple_choice, true_false, matching, ordering
  correctAnswer?: number | string | string[] | { [key: string]: string }; // Varies by type
  explanation?: string;
  points?: number;
  // For fill_in_blank
  blanks?: Array<{ position: number; correctAnswer: string }>;
  // For matching
  leftColumn?: string[];
  rightColumn?: string[];
  matchingPairs?: { [key: string]: string };
  // For ordering
  orderedItems?: string[];
}

export interface QuizGenerationResult {
  title: string;
  description?: string;
  questions: QuizQuestion[];
}

export interface QuizGenerationInput {
  model: string;
  materialTitle: string;
  learningObjectives?: string;
  materialContent: string;
  numberOfQuestions?: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  questionTypes?: QuestionType[]; // Array of question types to include
  mixTypes?: boolean; // If true, mix different question types
}

interface OllamaTagResponse {
  models?: Array<{
    name?: string;
    model?: string;
    modified_at?: string;
    size?: number;
    digest?: string;
    details?: {
      parameter_size?: string;
      quantization_level?: string;
    };
  }>;
}

const handleResponse = async (response: Response) => {
  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Ollama request failed with status ${response.status}`);
  }
  return response.json();
};

async function listModels(signal?: AbortSignal): Promise<OllamaModelSummary[]> {
  const res = await fetch(`${DEFAULT_OLLAMA_BASE_URL}/api/tags`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  const data: OllamaTagResponse = await handleResponse(res);
  return (data.models || []).map((model) => ({
    name: model.name || model.model || 'unknown-model',
    modifiedAt: model.modified_at,
    size: model.size,
    digest: model.digest,
    parameterSize: model.details?.parameter_size || null,
    quantizationLevel: model.details?.quantization_level || null,
  }));
}

const buildLessonPrompt = (input: LessonGenerationInput) => {
  const segments = [
    'You are an expert instructional designer crafting friendly lesson plans.',
    'Create a classroom-ready outline that feels human, concise, and easy to scan.',
    `Teacher prompt: ${input.teacherPrompt || 'Not provided'}`,
    `Learning objectives: ${input.learningObjectives || 'Not provided'}`,
    `Duration (minutes): ${input.durationMinutes || 'Not provided'}`,
    `Curriculum standards: ${input.standards || 'Not provided'}`,
    'Tone: encouraging, professional, and clear. Avoid dense paragraphs.',
    'Use Markdown headings (### Section Name) and bullet steps (- Do this ...).',
    'After the Markdown lesson, include a resources JSON block wrapped with <resources_json>...</resources_json> tags containing an array like:',
    '[{ "type": "video|article|worksheet|link", "title": "string", "url": "https://..." }]',
    'If no resources are recommended, return an empty JSON array inside the tags.',
  ];

  return segments.join('\n');
};

async function generateLessonPlan(input: LessonGenerationInput, signal?: AbortSignal): Promise<LessonGenerationResult> {
  const prompt = buildLessonPrompt(input);
  const res = await fetch(`${DEFAULT_OLLAMA_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: input.model,
      prompt,
      stream: false,
    }),
    signal,
  });

  const data = await handleResponse(res);
  const responseText = (data?.response || '').trim();

  let lessonPlan = responseText;
  let resources: any[] = [];

  const resourcesMatch = responseText.match(/<resources_json>([\s\S]*?)<\/resources_json>/i);
  if (resourcesMatch) {
    const jsonPayload = resourcesMatch[1].trim();
    try {
      const parsed = JSON.parse(jsonPayload);
      if (Array.isArray(parsed)) {
        resources = parsed;
      }
    } catch (error) {
      console.warn('Failed to parse resources JSON', error);
    }
    lessonPlan = responseText.replace(resourcesMatch[0], '').trim();
  }

  return {
    lessonPlan,
    resources,
  };
}

const buildQuizPrompt = (input: QuizGenerationInput) => {
  const numQuestions = input.numberOfQuestions || 5;
  const difficulty = input.difficulty || 'medium';
  const questionTypes = input.questionTypes || ['multiple_choice'];
  const mixTypes = input.mixTypes || false;
  
  // Build question type instructions
  const getQuestionTypeInstructions = (type: QuestionType): string => {
    switch (type) {
      case 'multiple_choice':
        return `{
      "type": "multiple_choice",
      "question": "Question text here",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Optional explanation"
    }`;
      case 'true_false':
        return `{
      "type": "true_false",
      "question": "Statement to evaluate",
      "options": ["True", "False"],
      "correctAnswer": 0,
      "explanation": "Optional explanation"
    }`;
      case 'short_answer':
        return `{
      "type": "short_answer",
      "question": "Question requiring a brief answer",
      "correctAnswer": "Expected answer or key points",
      "explanation": "Optional explanation"
    }`;
      case 'essay':
        return `{
      "type": "essay",
      "question": "Question requiring a detailed response",
      "correctAnswer": "Key points or rubric criteria",
      "explanation": "Optional explanation or grading guide"
    }`;
      case 'fill_in_blank':
        return `{
      "type": "fill_in_blank",
      "question": "Sentence with ___ blank(s) to fill",
      "blanks": [
        {"position": 0, "correctAnswer": "correct answer for first blank"},
        {"position": 1, "correctAnswer": "correct answer for second blank"}
      ],
      "explanation": "Optional explanation"
    }`;
      case 'matching':
        return `{
      "type": "matching",
      "question": "Match items from left column to right column",
      "leftColumn": ["Item 1", "Item 2", "Item 3"],
      "rightColumn": ["Match A", "Match B", "Match C"],
      "matchingPairs": {"Item 1": "Match A", "Item 2": "Match B", "Item 3": "Match C"},
      "explanation": "Optional explanation"
    }`;
      case 'ordering':
        return `{
      "type": "ordering",
      "question": "Arrange items in the correct order",
      "options": ["Item A", "Item B", "Item C", "Item D"],
      "orderedItems": ["Item A", "Item B", "Item C", "Item D"],
      "correctAnswer": [0, 1, 2, 3],
      "explanation": "Optional explanation"
    }`;
      default:
        return '';
    }
  };

  let typeInstructions = '';
  if (mixTypes && questionTypes.length > 1) {
    typeInstructions = `Generate a mix of ${questionTypes.join(', ')} question types. `;
    typeInstructions += `Distribute the ${numQuestions} questions across these types. `;
    typeInstructions += 'For each question type, use the appropriate format:\n\n';
    questionTypes.forEach(type => {
      typeInstructions += `${type.toUpperCase()}:\n${getQuestionTypeInstructions(type)}\n\n`;
    });
  } else {
    const primaryType = questionTypes[0] || 'multiple_choice';
    const typeName = primaryType.replace('_', ' ');
    typeInstructions = `CRITICAL: Generate EXACTLY ${numQuestions} ${typeName} questions. `;
    typeInstructions += `ALL questions MUST be of type "${primaryType}". `;
    typeInstructions += `Do NOT generate any other question types. `;
    typeInstructions += `Every single question must have "type": "${primaryType}".\n\n`;
    typeInstructions += `Use this format for ALL questions:\n\n${getQuestionTypeInstructions(primaryType)}\n\n`;
    typeInstructions += `REMINDER: Every question must have "type": "${primaryType}" - no exceptions.\n\n`;
  }
  
  const segments = [
    'You are an expert educational assessment designer creating diverse quiz questions based on instructional materials.',
    'Generate high-quality quiz questions that accurately assess understanding of the provided material.',
    '',
    `Material Title: ${input.materialTitle}`,
    input.learningObjectives ? `Learning Objectives: ${input.learningObjectives}` : '',
    '',
    'Material Content:',
    input.materialContent,
    '',
    `Generate ${numQuestions} questions with ${difficulty} difficulty level.`,
    typeInstructions,
    'General requirements for all questions:',
    '- Be clear, concise, and directly related to the material',
    '- Assess understanding of key concepts from the material',
    '- Include appropriate difficulty level',
    '- Optionally include explanations or grading criteria',
    '',
    'CRITICAL: You MUST respond with ONLY valid JSON. Wrap your JSON response in <quiz_json>...</quiz_json> tags.',
    '',
    'Required JSON format (no comments, no markdown, just pure JSON):',
    '{',
    '  "title": "Quiz title based on the material",',
    '  "description": "Brief description of what this quiz covers",',
    '  "questions": [',
    '    {',
    '      "type": "multiple_choice",',
    '      "question": "Your question text here",',
    '      "options": ["Option A", "Option B", "Option C", "Option D"],',
    '      "correctAnswer": 0,',
    '      "explanation": "Optional explanation"',
    '    }',
    '  ]',
    '}',
    '',
    'IMPORTANT:',
    '- Respond with ONLY the JSON object wrapped in <quiz_json> tags',
    '- Do NOT include any explanatory text before or after the JSON',
    '- Do NOT use markdown code blocks',
    '- Ensure all questions are relevant to the material content and learning objectives',
    '- For correctAnswer: use index (0-3) for multiple choice/true-false, string for short answer/essay, array for ordering, object for matching',
  ];
  
  // Add strict type requirement if only one type is requested
  if (!mixTypes && questionTypes.length === 1) {
    const requiredType = questionTypes[0];
    segments.push(
      '',
      `CRITICAL TYPE REQUIREMENT:`,
      `- You MUST generate ONLY ${requiredType.replace('_', ' ')} questions`,
      `- Every question in the "questions" array MUST have "type": "${requiredType}"`,
      `- Do NOT generate multiple_choice, true_false, or any other question type`,
      `- If you generate a question with a different type, it will be rejected`,
      `- ALL ${numQuestions} questions must be "${requiredType}" type - no exceptions`,
      `- Double-check that every question object has "type": "${requiredType}" before submitting`,
    );
  }

  return segments.filter(Boolean).join('\n');
};

async function generateQuiz(input: QuizGenerationInput, signal?: AbortSignal): Promise<QuizGenerationResult> {
  const prompt = buildQuizPrompt(input);
  const res = await fetch(`${DEFAULT_OLLAMA_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: input.model,
      prompt,
      stream: false,
    }),
    signal,
  });

  const data = await handleResponse(res);
  const responseText = (data?.response || '').trim();

  // Log the raw response for debugging (first 500 chars)
  console.log('Quiz generation response (first 500 chars):', responseText.substring(0, 500));

  // Helper function to clean JSON string
  const cleanJsonString = (jsonStr: string): string => {
    let cleaned = jsonStr;
    
    // Remove any leading text before the first {
    const firstBrace = cleaned.indexOf('{');
    if (firstBrace > 0) {
      cleaned = cleaned.substring(firstBrace);
    }
    
    // Remove any trailing text after the last }
    const lastBrace = cleaned.lastIndexOf('}');
    if (lastBrace >= 0 && lastBrace < cleaned.length - 1) {
      cleaned = cleaned.substring(0, lastBrace + 1);
    }
    
    // Remove single-line comments (// ...)
    cleaned = cleaned.replace(/\/\/.*$/gm, '');
    
    // Remove multi-line comments (/* ... */)
    cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, '');
    
    // Fix trailing commas in arrays and objects (more comprehensive)
    // Handle trailing commas before closing brackets/braces
    cleaned = cleaned.replace(/,(\s*[}\]])/g, '$1');
    
    // Fix missing commas between array elements or object properties
    // This is tricky - we need to be careful not to break valid JSON
    // We'll use a state machine approach for more complex fixes
    
    return cleaned;
  };

  // Helper function to repair JSON with more aggressive fixes
  const repairJson = (jsonStr: string, errorPosition?: number): string => {
    let repaired = jsonStr;
    
    // Step 1: Remove trailing commas (most common issue)
    repaired = repaired.replace(/,(\s*[}\]])/g, '$1');
    
    // Step 2: Fix double commas
    repaired = repaired.replace(/,,+/g, ',');
    
    // Step 3: Fix missing commas between array/object elements
    repaired = repaired.replace(/([}\]])[\s\n]+(\{)/g, '$1,$2');
    repaired = repaired.replace(/([}\]])[\s\n]+(\[)/g, '$1,$2');
    
    // Step 4: Fix missing commas after property values in objects
    // This handles "Expected ',' or '}' after property value" errors
    
    // Pattern 1: String value followed by property name
    // "value" "key": -> "value", "key":
    repaired = repaired.replace(/"\s+"([^"]+)":/g, '","$1":');
    
    // Pattern 2: Number, boolean, null, or closing brace/bracket followed by property name
    // value "key": -> value, "key":
    // Match: number, true, false, null, }, ] followed by whitespace and a property name
    repaired = repaired.replace(/(\d+)\s+"([^"]+)":/g, '$1,"$2":');
    repaired = repaired.replace(/(true|false|null)\s+"([^"]+)":/g, '$1,"$2":');
    repaired = repaired.replace(/([\]\}])\s+"([^"]+)":/g, '$1,"$2":');
    
    // Pattern 3: Any value followed by closing brace (should be fine, but ensure no trailing comma)
    // This is handled by trailing comma removal above
    
    // Pattern 4: Closing quote of string value followed by property name (more specific)
    // "value" "key": -> "value", "key":
    // This is a subset of Pattern 1, but we make it more explicit
    repaired = repaired.replace(/"([^"]*)"\s+"([^"]+)":/g, '"$1","$2":');
    
    // Step 6: Fix unescaped newlines in strings (replace with \n)
    // This is tricky - we need to avoid breaking valid JSON
    // We'll be conservative and only fix obvious cases
    
    // If we have an error position, try additional targeted fixes
    if (errorPosition !== undefined && errorPosition > 0) {
      const start = Math.max(0, errorPosition - 300);
      const end = Math.min(repaired.length, errorPosition + 300);
      const errorContext = repaired.substring(start, end);
      
      // Try to find the specific issue at the error position
      // Look for patterns that commonly cause "Expected ',' or '}'" errors
      
      // Pattern: property value ending with } or ] followed by another property
      const beforeError = repaired.substring(0, errorPosition);
      const afterError = repaired.substring(errorPosition);
      
      // Check if there's a missing comma right before the error position
      // Look backwards for a value-ending pattern, then forwards for a property name
      const valueEndPattern = /(["\d\]\}true|false|null])\s*$/;
      const propertyStartPattern = /^\s*"([^"]+)":/;
      
      if (valueEndPattern.test(beforeError.slice(-50)) && propertyStartPattern.test(afterError)) {
        // Missing comma detected - insert it
        const match = beforeError.match(/(["\d\]\}true|false|null])\s*$/);
        if (match) {
          const insertPos = beforeError.length - match[1].length;
          repaired = repaired.substring(0, insertPos + match[1].length) + ',' + repaired.substring(insertPos + match[1].length);
          console.log('Inserted missing comma at error position');
        }
      }
      
      // Count brackets to see if there's a mismatch
      const openBrackets = (beforeError.match(/\[/g) || []).length;
      const closeBrackets = (beforeError.match(/\]/g) || []).length;
      const openBraces = (beforeError.match(/\{/g) || []).length;
      const closeBraces = (beforeError.match(/\}/g) || []).length;
      
      if (openBrackets > closeBrackets) {
        console.warn('Bracket mismatch detected: more [ than ]');
      }
      
      if (openBraces > closeBraces) {
        console.warn('Brace mismatch detected: more { than }');
      }
    }
    
    // Final pass: remove any trailing commas that might have been introduced
    repaired = repaired.replace(/,(\s*[}\]])/g, '$1');
    
    return repaired;
  };

  // Try multiple extraction methods
  let jsonPayload: string | null = null;

  // Method 1: Extract from <quiz_json> tags
  const quizMatch = responseText.match(/<quiz_json>([\s\S]*?)<\/quiz_json>/i);
  if (quizMatch) {
    jsonPayload = quizMatch[1].trim();
  }

  // Method 2: Extract from markdown code blocks (handle both ```json and ```)
  if (!jsonPayload) {
    const codeBlockMatch = responseText.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    if (codeBlockMatch) {
      jsonPayload = codeBlockMatch[1].trim();
    }
  }

  // Method 3: Try to find JSON object in the response
  if (!jsonPayload) {
    const jsonObjectMatch = responseText.match(/\{[\s\S]*"questions"[\s\S]*\}/);
    if (jsonObjectMatch) {
      jsonPayload = jsonObjectMatch[0].trim();
    }
  }

  // Method 4: Try parsing the entire response as JSON
  if (!jsonPayload) {
    try {
      const parsed = JSON.parse(responseText);
      if (parsed.questions && Array.isArray(parsed.questions)) {
        // Already valid, return it
        return {
          title: parsed.title || `Quiz: ${input.materialTitle}`,
          description: parsed.description,
          questions: parsed.questions,
        } as QuizGenerationResult;
      }
    } catch (error) {
      // Not valid JSON, continue to error
    }
  }

  if (!jsonPayload) {
    console.error('Failed to extract JSON from response. Full response:', responseText);
    throw new Error('Quiz generation failed: No valid quiz JSON found in response. The AI model may not have followed the required format.');
  }

  try {
    // Clean up the JSON payload
    let cleanedPayload = cleanJsonString(jsonPayload);
    
    // Try parsing with multiple attempts
    let parsed: any;
    let parseError: Error | null = null;
    
    try {
      parsed = JSON.parse(cleanedPayload);
    } catch (firstError) {
      parseError = firstError instanceof Error ? firstError : new Error(String(firstError));
      
      // If parsing fails, try additional fixes
      console.warn('Initial JSON parse failed, attempting additional fixes...', parseError.message);
      
      // Extract error position if available
      const errorPositionMatch = parseError.message.match(/position (\d+)/);
      let errorPosition = errorPositionMatch ? parseInt(errorPositionMatch[1]) : undefined;
      
      // Try multiple repair attempts
      let lastError: Error | null = parseError;
      let attempts = 0;
      const maxAttempts = 3;
      
      while (attempts < maxAttempts) {
        attempts++;
        console.log(`Repair attempt ${attempts}...`);
        
        // Try to repair the JSON
        cleanedPayload = repairJson(cleanedPayload, errorPosition);
        
        try {
          parsed = JSON.parse(cleanedPayload);
          parseError = null;
          console.log(`JSON repair successful on attempt ${attempts}`);
          break;
        } catch (repairError) {
          lastError = repairError instanceof Error ? repairError : new Error(String(repairError));
          
          // Extract new error position
          const newErrorPositionMatch = lastError.message.match(/position (\d+)/);
          const newErrorPosition = newErrorPositionMatch ? parseInt(newErrorPositionMatch[1]) : undefined;
          
          // If error position hasn't changed, try more aggressive fixes
          if (newErrorPosition === errorPosition && attempts < maxAttempts) {
            // Apply more aggressive fixes
            // Fix missing commas more aggressively
            cleanedPayload = cleanedPayload.replace(/([\]\}"\dtrue|false|null])\s+"([^"]+)":/g, '$1,"$2":');
            cleanedPayload = cleanedPayload.replace(/"\s+"([^"]+)":/g, '","$1":');
            
            // Remove trailing commas again
            cleanedPayload = cleanedPayload.replace(/,(\s*[}\]])/g, '$1');
          }
          
          errorPosition = newErrorPosition;
        }
      }
      
      // If still failing after repair attempts, try extracting questions array
      if (parseError) {
        // Last attempt failed, try extracting questions array
        // Find the start of the questions array
        const questionsStartMatch = cleanedPayload.match(/"questions"\s*:\s*\[/);
        if (questionsStartMatch && questionsStartMatch.index !== undefined) {
          try {
            const arrayStart = questionsStartMatch.index + questionsStartMatch[0].length - 1; // Position of [
            let bracketCount = 0;
            let inString = false;
            let escapeNext = false;
            let arrayEnd = -1;
            
            // Find the matching closing bracket by counting brackets
            for (let i = arrayStart; i < cleanedPayload.length; i++) {
              const char = cleanedPayload[i];
              
              if (escapeNext) {
                escapeNext = false;
                continue;
              }
              
              if (char === '\\') {
                escapeNext = true;
                continue;
              }
              
              if (char === '"' && !escapeNext) {
                inString = !inString;
                continue;
              }
              
              if (!inString) {
                if (char === '[') bracketCount++;
                if (char === ']') {
                  bracketCount--;
                  if (bracketCount === 0) {
                    arrayEnd = i;
                    break;
                  }
                }
              }
            }
            
            if (arrayEnd > arrayStart) {
              // Extract the array content
              let questionsStr = cleanedPayload.substring(arrayStart + 1, arrayEnd);
              
              // Apply repair function to the questions array
              questionsStr = repairJson(questionsStr);
              
              // Remove trailing commas more aggressively
              questionsStr = questionsStr.replace(/,(\s*])/g, '$1');
              questionsStr = questionsStr.replace(/,(\s*$)/gm, '');
              
              // Try to parse just the questions array
              const questionsJson = '[' + questionsStr + ']';
              const questions = JSON.parse(questionsJson);
              parsed = {
                title: `Quiz: ${input.materialTitle}`,
                description: '',
                questions: questions,
              };
              parseError = null;
              console.log('Successfully extracted questions array');
            } else {
              throw new Error('Could not find matching closing bracket for questions array');
            }
          } catch (arrayError) {
            // Last resort: log the error with context
            const position = errorPosition || 0;
            const start = Math.max(0, position - 300);
            const end = Math.min(cleanedPayload.length, position + 300);
            const context = cleanedPayload.substring(start, end);
            
            console.error('JSON parsing failed at position', position);
            console.error('Error message:', parseError?.message || lastError?.message || arrayError);
            console.error('Context around error (600 chars):', context);
            console.error('Full cleaned payload length:', cleanedPayload.length);
            console.error('First 1000 chars of payload:', cleanedPayload.substring(0, 1000));
            
            throw new Error(
              `Quiz generation failed: Invalid JSON format at position ${position}. ` +
              `Error: ${parseError?.message || lastError?.message || arrayError}. ` +
              `The AI model may have generated malformed JSON. Please try again or use a different model.`
            );
          }
        } else {
          // Log full error details
          const position = errorPosition || 0;
          const start = Math.max(0, position - 300);
          const end = Math.min(cleanedPayload.length, position + 300);
          const context = cleanedPayload.substring(start, end);
          
          console.error('JSON parsing failed - could not extract questions array');
          console.error('Error at position', position);
          console.error('Context around error:', context);
          console.error('Full cleaned payload (first 2000 chars):', cleanedPayload.substring(0, 2000));
          
          throw new Error(
            `Quiz generation failed: Invalid JSON format. ${parseError?.message || lastError?.message || 'Unknown error'}. ` +
            `The AI model may have generated malformed JSON. Please try again or use a different model.`
          );
        }
      }
    }
    
    if (parseError) {
      throw parseError;
    }
    
    // Validate the structure
    if (!parsed.questions || !Array.isArray(parsed.questions)) {
      throw new Error('Invalid quiz format: missing questions array');
    }

    // Determine expected question types from input
    const expectedTypes = input.questionTypes && input.questionTypes.length > 0 
      ? input.questionTypes 
      : ['multiple_choice'];
    const isSingleType = !input.mixTypes && expectedTypes.length === 1;
    const expectedType = isSingleType ? expectedTypes[0] : null;

    // Validate each question based on type
    const validatedQuestions: QuizQuestion[] = parsed.questions.map((q: any, index: number) => {
      // Log question structure for debugging
      if (!q.question) {
        console.error(`Question at index ${index} is missing question text:`, JSON.stringify(q, null, 2));
        // Try to use a default question text if available
        const fallbackQuestion = q.text || q.prompt || `Question ${index + 1}`;
        if (!fallbackQuestion || fallbackQuestion === `Question ${index + 1}`) {
          throw new Error(`Invalid question format at index ${index}: missing question text`);
        }
        q.question = fallbackQuestion;
      }

      let questionType = (q.type || 'multiple_choice') as QuestionType;
      
      // Handle type mismatches - if a specific type was requested but AI generated different type
      if (expectedType && questionType !== expectedType) {
        const originalType = questionType;
        console.warn(`Question at index ${index} has type "${originalType}" but expected "${expectedType}". Attempting conversion...`);
        
        // Try to convert to expected type
        if (expectedType === 'essay' || expectedType === 'short_answer') {
          // Convert multiple_choice/true_false to essay/short_answer
          if (questionType === 'multiple_choice' || questionType === 'true_false') {
            // Extract the correct answer from options if available
            const correctAnswerValue = q.correctAnswer !== undefined ? q.correctAnswer : q.answer;
            let answerText = '';
            
            if (Array.isArray(q.options) && typeof correctAnswerValue === 'number' && 
                correctAnswerValue >= 0 && correctAnswerValue < q.options.length) {
              // Use the selected option as the answer text, but make it more descriptive for essay
              const selectedOption = q.options[correctAnswerValue];
              if (expectedType === 'essay') {
                answerText = `Key points should include: ${selectedOption}. Provide a comprehensive explanation addressing the question.`;
              } else {
                answerText = selectedOption;
              }
            } else if (typeof correctAnswerValue === 'string') {
              answerText = correctAnswerValue;
            } else {
              // Use a generic answer
              answerText = expectedType === 'essay' 
                ? 'Key points should address the question comprehensively with detailed explanation.'
                : 'Provide a brief answer addressing the question.';
            }
            
            // Update the question object to match expected type
            q.type = expectedType;
            q.correctAnswer = answerText;
            // Remove options since essay/short_answer don't use them
            delete q.options;
            questionType = expectedType;
            console.log(`Converted question ${index + 1} from "${originalType}" to "${expectedType}"`);
          } else {
            // For other types, just change the type
            q.type = expectedType;
            questionType = expectedType;
            console.log(`Converted question ${index + 1} from "${originalType}" to "${expectedType}"`);
          }
        } else if (expectedType === 'multiple_choice' && (questionType === 'essay' || questionType === 'short_answer')) {
          // Can't easily convert essay/short_answer to multiple_choice
          // Keep original type but log warning
          console.warn(`Cannot convert ${questionType} to ${expectedType}. Keeping original type but this may cause issues.`);
        } else {
          // For other mismatches, try to use the expected type
          questionType = expectedType as QuestionType;
          q.type = expectedType;
          console.log(`Forcing question ${index + 1} to type "${expectedType}"`);
        }
      }
      
      const validatedQuestion: QuizQuestion = {
        type: questionType,
        question: q.question,
        explanation: q.explanation,
        points: q.points,
      };

      // Handle alternative field names (some models use "answer" instead of "correctAnswer")
      const correctAnswer = q.correctAnswer !== undefined ? q.correctAnswer : q.answer;
      
      // Log problematic questions for debugging
      if (questionType === 'multiple_choice' && (!Array.isArray(q.options) || q.options.length < 2)) {
        console.warn(`Question at index ${index} has invalid options:`, {
          question: q.question?.substring(0, 100),
          type: q.type,
          options: q.options,
          correctAnswer: correctAnswer,
          fullQuestion: q
        });
      }
      
      // Log all questions for debugging
      console.log(`Processing question ${index + 1} of type ${questionType}:`, {
        question: q.question?.substring(0, 50),
        hasCorrectAnswer: correctAnswer !== undefined,
        correctAnswerType: typeof correctAnswer,
        correctAnswerValue: correctAnswer,
        hasAnswer: q.answer !== undefined,
        answerValue: q.answer,
      });

      // Validate based on question type
      switch (questionType) {
        case 'multiple_choice':
          // Handle missing or invalid options array
          if (!Array.isArray(q.options) || q.options.length < 2) {
            // Try to find options in alternative fields
            const altOptions = q.choices || q.alternatives || [];
            
            if (Array.isArray(altOptions) && altOptions.length >= 2) {
              q.options = altOptions;
            } else {
              // If we have a string answer but no options, this might be a short_answer question
              if (typeof correctAnswer === 'string' && correctAnswer.length > 0) {
                console.warn(`Question at index ${index} appears to be short_answer but marked as multiple_choice. Converting...`);
                // Convert to short_answer
                validatedQuestion.type = 'short_answer';
                validatedQuestion.correctAnswer = correctAnswer;
                return validatedQuestion;
              }
              
              // If we have a correctAnswer string but no options, we can't validate properly
              console.warn(`Question at index ${index} is missing options array. Question: ${q.question?.substring(0, 50)}...`);
              console.warn(`Full question object:`, JSON.stringify(q, null, 2));
              
              // If we have a numeric answer but no options, we can't validate
              throw new Error(`Invalid ${questionType} question at index ${index}: options array required. Question text: "${q.question?.substring(0, 100)}". Full question data: ${JSON.stringify(q)}`);
            }
          }
          
          // Handle string answers (map to index)
          if (typeof correctAnswer === 'string') {
            const normalizedAnswer = correctAnswer.toLowerCase().trim();
            
            // Try exact match first
            let answerIndex = q.options.findIndex((opt: string) => opt === correctAnswer);
            
            // Try case-insensitive exact match
            if (answerIndex === -1) {
              answerIndex = q.options.findIndex((opt: string) => 
                opt.toLowerCase().trim() === normalizedAnswer
              );
            }
            
            // Try word boundary match (answer is a word within the option, including comma-separated lists)
            if (answerIndex === -1) {
              const answerWords = normalizedAnswer.split(/[\s,]+/).filter(w => w.length > 0);
              answerIndex = q.options.findIndex((opt: string) => {
                const normalizedOpt = opt.toLowerCase().trim();
                // Split option by commas and spaces to handle comma-separated lists
                const optionParts = normalizedOpt.split(/[,;]/).map(p => p.trim());
                
                // Check if any word from the answer matches any part of the option
                return answerWords.some(word => {
                  // Check exact match in comma-separated parts
                  if (optionParts.some(part => part === word || part.includes(word))) {
                    return true;
                  }
                  // Check word boundary match in the full option
                  const wordRegex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
                  return wordRegex.test(normalizedOpt);
                });
              });
            }
            
            // Try substring match (answer is contained in option or vice versa)
            if (answerIndex === -1) {
              answerIndex = q.options.findIndex((opt: string) => {
                const normalizedOpt = opt.toLowerCase().trim();
                return normalizedOpt.includes(normalizedAnswer) || normalizedAnswer.includes(normalizedOpt);
              });
            }
            
            if (answerIndex === -1) {
              console.warn(`Could not find match for answer "${correctAnswer}" in options:`, q.options);
              console.warn(`Question at index ${index}:`, q.question?.substring(0, 100));
              // Try to find the best match by checking if answer appears anywhere in any option
              const bestMatch = q.options.findIndex((opt: string) => {
                const normalizedOpt = opt.toLowerCase();
                return normalizedOpt.includes(normalizedAnswer) || 
                       normalizedAnswer.split(/\s+/).some(word => normalizedOpt.includes(word.toLowerCase()));
              });
              
              if (bestMatch !== -1) {
                console.warn(`Using best match (index ${bestMatch}) for answer "${correctAnswer}"`);
                answerIndex = bestMatch;
              } else {
                throw new Error(`Invalid correctAnswer for ${questionType} at index ${index}: answer "${correctAnswer}" not found in options: ${JSON.stringify(q.options)}. Question: "${q.question?.substring(0, 100)}"`);
              }
            }
            
            validatedQuestion.options = q.options;
            validatedQuestion.correctAnswer = answerIndex;
          } else if (typeof correctAnswer === 'number' && correctAnswer >= 0 && correctAnswer < q.options.length) {
            validatedQuestion.options = q.options;
            validatedQuestion.correctAnswer = correctAnswer;
          } else {
            throw new Error(`Invalid correctAnswer for ${questionType} at index ${index}: must be a number (0-${q.options.length - 1}) or a string matching an option`);
          }
          break;

        case 'true_false':
          // Handle true/false questions - they might have options or just a boolean answer
          if (Array.isArray(q.options) && q.options.length >= 2) {
            // Standard format with options
            if (typeof correctAnswer === 'string') {
              const answerIndex = q.options.findIndex((opt: string) => opt.toLowerCase() === correctAnswer.toLowerCase());
              if (answerIndex === -1) {
                // Try boolean mapping
                const boolValue = typeof correctAnswer === 'boolean' ? correctAnswer : 
                  (correctAnswer === 'true' || correctAnswer === 'True');
                validatedQuestion.options = q.options;
                validatedQuestion.correctAnswer = boolValue ? 0 : 1; // True is usually first option
              } else {
                validatedQuestion.options = q.options;
                validatedQuestion.correctAnswer = answerIndex;
              }
            } else if (typeof correctAnswer === 'boolean') {
              validatedQuestion.options = q.options;
              validatedQuestion.correctAnswer = correctAnswer ? 0 : 1; // True is usually first option
            } else if (typeof correctAnswer === 'number' && correctAnswer >= 0 && correctAnswer < q.options.length) {
              validatedQuestion.options = q.options;
              validatedQuestion.correctAnswer = correctAnswer;
            } else {
              // Default: assume True/False options
              validatedQuestion.options = ['True', 'False'];
              validatedQuestion.correctAnswer = (typeof correctAnswer === 'boolean' && correctAnswer) || 
                (typeof correctAnswer === 'string' && correctAnswer.toLowerCase() === 'true') ? 0 : 1;
            }
          } else {
            // No options provided, create default True/False options
            validatedQuestion.options = ['True', 'False'];
            if (typeof correctAnswer === 'boolean') {
              validatedQuestion.correctAnswer = correctAnswer ? 0 : 1;
            } else if (typeof correctAnswer === 'string') {
              validatedQuestion.correctAnswer = correctAnswer.toLowerCase() === 'true' ? 0 : 1;
            } else {
              throw new Error(`Invalid true_false question at index ${index}: cannot determine correct answer`);
            }
          }
          break;

        case 'short_answer':
        case 'essay':
          // Handle both "correctAnswer" and "answer" field names, plus many alternatives
          const answerText = correctAnswer || q.answer || q.keyPoints || q.expectedAnswer || q.sampleAnswer || q.rubric || q.response;
          
          // If answer is missing or not a string, provide a default
          if (!answerText || typeof answerText !== 'string') {
            console.warn(`Question at index ${index} (${questionType}) is missing answer field.`);
            console.warn(`Question text:`, q.question?.substring(0, 100));
            console.warn(`Available fields:`, Object.keys(q));
            console.warn(`Full question object:`, JSON.stringify(q, null, 2));
            
            // Use a placeholder that indicates manual grading needed
            if (q.question) {
              validatedQuestion.correctAnswer = `[Manual grading required - No answer key provided. Question: "${q.question.substring(0, 80)}..."]`;
            } else {
              validatedQuestion.correctAnswer = '[Answer key not provided - requires manual grading]';
            }
            console.warn(`Using placeholder answer for ${questionType} question at index ${index}`);
          } else {
            validatedQuestion.correctAnswer = answerText;
          }
          break;

        case 'fill_in_blank':
          // Try alternative field names
          const blanks = q.blanks || q.fillIns || q.blankAnswers || [];
          if (!Array.isArray(blanks) || blanks.length === 0) {
            console.warn(`Question at index ${index} (fill_in_blank) is missing blanks. Converting to short_answer.`);
            // Convert to short_answer if we have a question but no blanks
            validatedQuestion.type = 'short_answer';
            validatedQuestion.correctAnswer = correctAnswer || q.answer || '[Manual grading required]';
            return validatedQuestion;
          }
          validatedQuestion.blanks = blanks;
          break;

        case 'matching':
          // Try alternative field names
          const leftCol = q.leftColumn || q.leftItems || q.columnA || [];
          const rightCol = q.rightColumn || q.rightItems || q.columnB || [];
          const pairs = q.matchingPairs || q.pairs || q.matches || {};
          
          if (!Array.isArray(leftCol) || !Array.isArray(rightCol) || !pairs || Object.keys(pairs).length === 0) {
            console.warn(`Question at index ${index} (matching) has invalid structure. Converting to short_answer.`);
            // Convert to short_answer if structure is invalid
            validatedQuestion.type = 'short_answer';
            validatedQuestion.correctAnswer = correctAnswer || q.answer || '[Manual grading required]';
            return validatedQuestion;
          }
          validatedQuestion.leftColumn = leftCol;
          validatedQuestion.rightColumn = rightCol;
          validatedQuestion.matchingPairs = pairs;
          break;

        case 'ordering':
          // Try alternative field names
          const orderOptions = q.options || q.items || [];
          const orderedItems = q.orderedItems || q.correctOrder || q.sequence || [];
          
          if (!Array.isArray(orderOptions) || !Array.isArray(orderedItems)) {
            console.warn(`Question at index ${index} (ordering) has invalid structure. Converting to short_answer.`);
            // Convert to short_answer if structure is invalid
            validatedQuestion.type = 'short_answer';
            validatedQuestion.correctAnswer = correctAnswer || q.answer || '[Manual grading required]';
            return validatedQuestion;
          }
          
          validatedQuestion.options = orderOptions;
          validatedQuestion.orderedItems = orderedItems;
          
          // Calculate correctAnswer if not provided
          if (q.correctAnswer && Array.isArray(q.correctAnswer)) {
            // Convert number array to string array for type compatibility
            validatedQuestion.correctAnswer = q.correctAnswer.map((idx: number | string) => String(idx));
          } else {
            // Map ordered items to their indices in options, filter out -1, and convert to strings
            const indices = orderedItems.map((item: string) => 
              orderOptions.findIndex((opt: string) => opt === item)
            ).filter((idx: number) => idx !== -1).map((idx: number) => String(idx));
            validatedQuestion.correctAnswer = indices.length > 0 ? indices : ['0'];
          }
          break;

        default:
          // Default to multiple choice if type is unknown but has options
          if (Array.isArray(q.options) && q.options.length >= 2) {
            validatedQuestion.type = 'multiple_choice';
            validatedQuestion.options = q.options;
            // Try to determine correct answer
            if (typeof correctAnswer === 'number' && correctAnswer >= 0 && correctAnswer < q.options.length) {
              validatedQuestion.correctAnswer = correctAnswer;
            } else if (typeof correctAnswer === 'string') {
              // Use the matching logic from multiple_choice case
              const normalizedAnswer = correctAnswer.toLowerCase().trim();
              let answerIndex = q.options.findIndex((opt: string) => opt.toLowerCase().trim() === normalizedAnswer);
              if (answerIndex === -1) {
                answerIndex = q.options.findIndex((opt: string) => {
                  const normalizedOpt = opt.toLowerCase();
                  return normalizedOpt.includes(normalizedAnswer) || normalizedAnswer.includes(normalizedOpt);
                });
              }
              validatedQuestion.correctAnswer = answerIndex !== -1 ? answerIndex : 0;
            } else {
              validatedQuestion.correctAnswer = 0; // Default to first option
            }
          } else {
            // If no valid structure, convert to short_answer
            console.warn(`Question at index ${index} has unknown type "${questionType}" and invalid structure. Converting to short_answer.`);
            validatedQuestion.type = 'short_answer';
            validatedQuestion.correctAnswer = correctAnswer || q.answer || '[Manual grading required]';
          }
      }

      return validatedQuestion;
    });

    return {
      title: parsed.title || `Quiz: ${input.materialTitle}`,
      description: parsed.description,
      questions: validatedQuestions,
    };
  } catch (error) {
    console.error('Failed to parse quiz JSON', error);
    throw new Error(`Quiz generation failed: ${error instanceof Error ? error.message : 'Invalid JSON format'}`);
  }
}

export const ollamaService = {
  baseUrl: DEFAULT_OLLAMA_BASE_URL,
  listModels,
  generateLessonPlan,
  generateQuiz,
};


