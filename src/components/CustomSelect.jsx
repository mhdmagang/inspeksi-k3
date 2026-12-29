import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export default function CustomSelect({
  value,
  options,
  onChange,
  placeholder = 'Pilih...',
  align = 'left',
  shape = 'pill',
  disabled = false,
  className = '',
  buttonClassName = '',
  menuClassName = '',
  ariaLabel,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const listId = useId()

  const isOpen = open && !disabled
  const selectedOption = options.find((opt) => opt.value === value)
  const radiusClass = shape === 'rounded' ? 'rounded-xl' : 'rounded-full'

  useEffect(() => {
    if (!isOpen) return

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
  }, [isOpen])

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
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2.5 ${radiusClass} border bg-white px-4 py-2 text-left text-sm font-medium transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 ${
          isOpen
            ? 'border-emerald-600 text-slate-900 ring-[3px] ring-emerald-200/80'
            : 'border-slate-300/90 text-slate-700 hover:border-slate-400'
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
            isOpen ? 'rotate-180 text-emerald-600' : 'text-slate-500'
          }`}
        />
      </button>

      <div
        data-open={isOpen ? 'true' : 'false'}
        aria-hidden={!isOpen}
        className={`dropdown-panel absolute top-full z-50 mt-2 min-w-[11rem] w-full sm:w-max sm:min-w-full max-w-[min(17.5rem,calc(100vw-2rem))] origin-top ${
          align === 'right' ? 'right-0' : 'left-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12)]">
          <div
            id={listId}
            role="listbox"
            className={`max-h-[16.5rem] overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:my-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300/90 ${menuClassName}`}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={isOpen ? undefined : -1}
                  onClick={() => handleSelect(opt.value)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                    isSelected
                      ? 'bg-emerald-100/80 font-semibold text-emerald-950'
                      : 'font-normal text-slate-700 hover:bg-slate-50 active:bg-slate-100'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate">
                      {opt.label}
                      {typeof opt.count === 'number' && (
                        <span
                          className={`ml-1 ${
                            isSelected ? 'text-emerald-800/80' : 'text-slate-400'
                          }`}
                        >
                          ({opt.count})
                        </span>
                      )}
                    </span>
                    {opt.hint && (
                      <span
                        className={`block text-[11px] font-normal ${
                          isSelected ? 'text-emerald-800/80' : 'text-slate-400'
                        }`}
                      >
                        {opt.hint}
                      </span>
                    )}
                  </span>
                  {isSelected && (
                    <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}