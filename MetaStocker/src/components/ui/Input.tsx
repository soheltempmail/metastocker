
import { InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    labelClassName?: string;
    error?: string;
}

export function Input({ label, labelClassName = '', error, className = '', ...props }: InputProps) {
    return (
        <div className="w-full">
            {label && (
                <label className={`block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300 ${labelClassName}`}>
                    {label}
                </label>
            )}
            <input
                className={`
          input-modern w-full
          ${error ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20' : ''}
          ${className}
        `}
                {...props}
            />
            {error && (
                <p className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>
            )}
        </div>
    );
}
