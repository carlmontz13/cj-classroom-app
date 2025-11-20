import * as React from 'react';
import { TextInput, TextInputProps, View } from 'react-native';

import { cn } from '@/lib/cn';
import { Text } from './Text';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: boolean;
  errorMessage?: string;
  helperText?: string;
}

const Input = React.forwardRef<React.ElementRef<typeof TextInput>, InputProps>(
  ({ className, label, error, errorMessage, helperText, ...props }, ref) => {
    return (
      <View className="mb-2">
        {label && (
          <Text variant="subhead" color="secondary" className="mb-2">
            {label}
          </Text>
        )}
        <TextInput
          ref={ref}
          className={cn(
            'h-11 rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground',
            error && 'border-destructive',
            className
          )}
          placeholderTextColor="rgb(142, 142, 147)"
          {...props}
        />
        {(errorMessage || helperText) && (
          <Text
            variant="caption1"
            color={error ? 'primary' : 'tertiary'}
            className={cn('mt-1', error && 'text-destructive')}>
            {error ? errorMessage : helperText}
          </Text>
        )}
      </View>
    );
  }
);

Input.displayName = 'Input';

export { Input };

