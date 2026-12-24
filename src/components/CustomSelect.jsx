import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export default function CustomSelect({
  value,
  options,
  onChange,
  placeholder = 'Pilih...',
  align = 'left',
  disabled = false,
  className = '',
  buttonClassName = '',
  ariaLabel,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const listId = useId()

  const selectedOption = options.find((opt) => opt.value === value)

  useEffect(() => {
    if (!open) return

    function handlePointerDown(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function handleSelect(nextValue) {
    onChange(nextValue)
    setOpen(false)
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2 text-left text-sm font-medium transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 ${
          open
            ? 'border-emerald-600 text-slate-900 ring-4 ring-emerald-100'
            : 'border-slate-300 text-slate-700 hover:border-slate-400'
        } ${buttonClassName}`}
      >
        <span className="truncate">
          {selectedOption ? (
            <>
              {selectedOption.label}
              {typeof selectedOption.count === 'number' && (
                <span className="ml-1 font-normal text-slate-500">
                  ({selectedOption.count})
                </span>
              )}
            </>
          ) : (
            <span className="font-normal text-slate-400">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-emerald-700' : 'text-slate-500'
          }`}
        />
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          className={`absolute top-full z-50 mt-2 max-h-64 min-w-full w-max max-w-[min(19rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(opt.value)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                  isSelected
                    ? 'bg-emerald-50 font-semibold text-emerald-900'
                    : 'font-normal text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate">
                    {opt.label}
                    {typeof opt.count === 'number' && (
                      <span
                        className={`ml-1 ${
                          isSelected ? 'text-emerald-700/80' : 'text-slate-400'
                        }`}
                      >
                        ({opt.count})
                      </span>
                    )}
                  </span>
                  {opt.hint && (
                    <span
                      className={`block text-[11px] font-normal ${
                        isSelected ? 'text-emerald-700/80' : 'text-slate-400'
                      }`}
                    >
                      {opt.hint}
                    </span>
                  )}
                </span>
                {isSelected && (
                  <Check className="h-4 w-4 shrink-0 text-emerald-700" />
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}