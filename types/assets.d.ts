/**
 * bun 的 `loader: { ".css": "text" }` 把样式表当字符串导入；
 * 这里给 TS 一个声明，让 `import css from "./x.css"` 拿到 string。
 */
declare module "*.css" {
  const text: string;
  export default text;
}
