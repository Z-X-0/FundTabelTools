/**
 * 防抖函数：延迟 trailing 调用，支持 cancel
 *
 * 替代 lodash.debounce —— 本项目仅用到 debounce + cancel，
 * 内置实现可避免引入 @types/lodash 依赖，且类型更可控。
 */

export interface DebouncedFunction {
  (): void;
  /** 取消尚未触发的 pending 调用 */
  cancel: () => void;
}

/**
 * @param fn 需防抖的函数（无参；若需传参请用闭包捕获）
 * @param wait 延迟毫秒
 * @returns 防抖后的函数，附带 cancel() 方法
 */
export function debounce(fn: () => void, wait: number): DebouncedFunction {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const debounced = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, wait);
  };

  debounced.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return debounced;
}
