import { useEffect, useState } from 'react'

export interface VisualViewportMetrics {
  top: number
  height: number
}

/**
 * 追踪移动端可视视口（含 iOS / Android 虚拟键盘弹起时的高度与偏移），
 * 用于 Bottom Sheet 与长表单保持顶部与底部保存栏始终可达。
 */
export function useVisualViewport(active: boolean): VisualViewportMetrics | null {
  const [viewport, setViewport] = useState<VisualViewportMetrics | null>(null)

  useEffect(() => {
    if (!active || typeof window === 'undefined' || !window.visualViewport) {
      return
    }
    const vv = window.visualViewport
    const update = () => {
      setViewport({ top: vv.offsetTop, height: vv.height })
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [active])

  return active ? viewport : null
}
