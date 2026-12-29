import { useEffect, useRef, useState } from 'react'

export default function AnimatedNumber({
  value = 0,
  duration = 650,
  suffix = '',
  className = '',
}) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0
  const [display, setDisplay] = useState(0)
  const prevValueRef = useRef(0)

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (prefersReduced) {
      setDisplay(target)
      prevValueRef.current = target
      return undefined
    }

    const from = prevValueRef.current
    if (from === target) {
      setDisplay(target)
      return undefined
    }

    let frameId = 0
    const startTime = performance.now()

    function tick(now) {
      const elapsed = now - startTime
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(from + (target - from) * eased))

      if (progress < 1) {
        frameId = requestAnimationFrame(tick)
      } else {
        setDisplay(target)
        prevValueRef.current = target
      }
    }

    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [target, duration])

  return (
    <span className={className}>
      {display}
      {suffix}
    </span>
  )
}