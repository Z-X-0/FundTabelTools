// 静态资源模块声明：Vite 打包时 svg/png 等以 URL 字符串形式导入，
// tsc 原生不识别这些扩展名，需在此声明默认导出为 string。
declare module "*.svg" {
  const src: string;
  export default src;
}

declare module "*.png" {
  const src: string;
  export default src;
}

declare module "*.jpg" {
  const src: string;
  export default src;
}

declare module "*.jpeg" {
  const src: string;
  export default src;
}
