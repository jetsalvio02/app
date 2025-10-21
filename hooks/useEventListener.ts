import { useEffect, useRef } from "react"

interface EventListenerOptions {
  capture?: boolean
  passive?: boolean
  once?: boolean
}

export const useEventListener = <K extends keyof WindowEventMap>(
  eventName: K,
  handler: (event: WindowEventMap[K]) => void,
  element: HTMLElement | Window | Document = window,
  options?: EventListenerOptions
): void => {
  const savedHandler = useRef(handler)

  useEffect(() => {
    savedHandler.current = handler
  }, [handler])

  useEffect(() => {
    const targetElement = element || window
    const eventListener = (event: Event) => savedHandler.current(event as WindowEventMap[K])

    targetElement.addEventListener(eventName, eventListener, options)

    return () => {
      targetElement.removeEventListener(eventName, eventListener, options)
    }
  }, [eventName, element, options])
}

// Hook for managing intervals with cleanup
export const useInterval = (callback: () => void, delay: number | null): void => {
  const savedCallback = useRef(callback)

  useEffect(() => {
    savedCallback.current = callback
  }, [callback])

  useEffect(() => {
    if (delay !== null) {
      const id = setInterval(() => savedCallback.current(), delay)
      return () => clearInterval(id)
    }
  }, [delay])
}

// Hook for managing timeouts with cleanup
export const useTimeout = (callback: () => void, delay: number | null): void => {
  const savedCallback = useRef(callback)

  useEffect(() => {
    savedCallback.current = callback
  }, [callback])

  useEffect(() => {
    if (delay !== null) {
      const id = setTimeout(() => savedCallback.current(), delay)
      return () => clearTimeout(id)
    }
  }, [delay])
}

// Hook for managing subscriptions with cleanup
export const useSubscription = <T>(
  subscribe: () => { unsubscribe: () => void } | (() => void),
  deps: React.DependencyList = []
): void => {
  useEffect(() => {
    const subscription = subscribe()

    return () => {
      if (typeof subscription === "function") {
        subscription()
      } else if (subscription && typeof subscription.unsubscribe === "function") {
        subscription.unsubscribe()
      }
    }
  }, deps)
}
