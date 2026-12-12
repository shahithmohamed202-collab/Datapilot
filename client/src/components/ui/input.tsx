import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const inputWrapperVariants = cva(
  [
    'flex w-full items-center gap-2 rounded-md border text-sm transition-colors duration-150',
    'focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1 focus-within:ring-offset-background',
    'has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50',
  ].join(' '),
  {
    variants: {
      variant: {
        default: 'border-input bg-background hover:border-muted-foreground/40',
        filled: 'border-transparent bg-surface-elevated hover:bg-muted/80',
        ghost: 'border-transparent bg-transparent hover:bg-accent/50',
      },
      inputSize: {
        sm: 'h-8 px-2.5 text-xs',
        default: 'h-9 px-3 text-sm',
        lg: 'h-10 px-3.5 text-sm',
      },
      error: {
        true: 'border-destructive focus-within:ring-destructive',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'default',
      inputSize: 'default',
      error: false,
    },
  },
);

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'>,
    VariantProps<typeof inputWrapperVariants> {
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      containerClassName,
      type = 'text',
      variant,
      inputSize,
      error,
      leftIcon,
      rightElement,
      ...props
    },
    ref,
  ) => (
    <div className={cn(inputWrapperVariants({ variant, inputSize, error }), containerClassName)}>
      {leftIcon && (
        <span className="flex shrink-0 items-center text-muted-foreground" aria-hidden="true">
          {leftIcon}
        </span>
      )}
      <input
        ref={ref}
        type={type}
        aria-invalid={error ? true : undefined}
        className={cn(
          'w-full min-w-0 bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed',
          className,
        )}
        {...props}
      />
      {rightElement && <span className="flex shrink-0 items-center">{rightElement}</span>}
    </div>
  ),
);
Input.displayName = 'Input';
