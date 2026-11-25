interface ToggleProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label?: string;
    disabled?: boolean;
    labelClassName?: string;
}

export function Toggle({ checked, onChange, label, disabled = false, labelClassName = "text-sm font-medium cursor-pointer" }: ToggleProps) {
    return (
        <div className="flex items-center justify-between gap-2">
            {label && (
                <label
                    className={labelClassName}
                    onClick={() => !disabled && onChange(!checked)}
                >
                    {label}
                </label>
            )}
            <button
                type="button"
                onClick={() => onChange(!checked)}
                disabled={disabled}
                className={`
          w-11 h-6 flex items-center rounded-full p-1 transition-all duration-300
          ${checked
                        ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 shadow-sm shadow-emerald-500/30'
                        : 'bg-gray-700'
                    }
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
                role="switch"
                aria-checked={checked}
            >
                <div
                    className={`
            ${checked ? 'bg-slate-950' : 'bg-white'} w-4 h-4 rounded-full shadow-md 
            transform transition-transform duration-300
            ${checked ? 'translate-x-5' : 'translate-x-0'}
          `}
                />
            </button>
        </div>
    );
}
