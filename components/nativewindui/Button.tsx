import { VariantProps, cva } from 'class-variance-authority';
import * as React from 'react';
import { ActivityIndicator, Pressable, PressableProps } from 'react-native';

import { cn } from '@/lib/cn';
import { Text } from './Text';

const buttonVariants = cva(
  'flex-row items-center justify-center rounded-lg px-4 py-3 active:opacity-70 disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary',
        destructive: 'bg-destructive',
        outline: 'border border-border bg-transparent',
        secondary: 'bg-secondary',
        ghost: 'bg-transparent',
        link: 'bg-transparent',
      },
      size: {
        default: 'h-11 px-4',
        sm: 'h-9 px-3',
        lg: 'h-12 px-8',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps extends PressableProps, VariantProps<typeof buttonVariants> {
  children: React.ReactNode;
  loading?: boolean;
}

const Button = React.forwardRef<React.ElementRef<typeof Pressable>, ButtonProps>(
  ({ className, variant, size, children, loading, disabled, ...props }, ref) => {
    return (
      <Pressable
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        ref={ref}
        {...props}>
        {loading ? (
          <ActivityIndicator
            size="small"
            color={variant === 'outline' || variant === 'ghost' || variant === 'link' ? undefined : 'white'}
          />
        ) : (
          <Text
            variant="body"
            className={
              variant === 'default' || variant === 'destructive' || variant === 'secondary'
                ? 'text-primary-foreground'
                : variant === 'ghost' || variant === 'link'
                  ? 'text-primary'
                  : variant === 'outline'
                    ? 'text-foreground'
                    : ''
            }>
            {children}
          </Text>
        )}
      </Pressable>
    );
  }
);

Button.displayName = 'Button';

export { Button, buttonVariants };

