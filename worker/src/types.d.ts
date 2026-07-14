// Matches the "Data" module rule in wrangler.jsonc.
declare module '*.ttf' {
  const data: ArrayBuffer;
  export default data;
}
