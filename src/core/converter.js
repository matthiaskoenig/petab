// The C ABI of sbml2cellml (crates/wasm). Each conversion gets its own memory,
// released with the instance, including if the converter traps.
function invoke(module, operation, ...inputs) {
  const api = new WebAssembly.Instance(module).exports;
  function write(text) {
    const bytes = new TextEncoder().encode(text);
    const pointer = api.allocate(bytes.length) >>> 0;
    new Uint8Array(api.memory.buffer, pointer, bytes.length).set(bytes);
    return [pointer, bytes.length];
  }

  const out = api.allocate(8) >>> 0;
  api[operation](...inputs.flatMap(write), out);
  const output = new DataView(api.memory.buffer, out, 8);
  const pointer = output.getUint32(0, true);
  const length = output.getUint32(4, true);
  const result = JSON.parse(new TextDecoder().decode(new Uint8Array(api.memory.buffer, pointer, length)));
  if (result.error) throw new Error(result.error);
  return result;
}

/** Convert a self-contained CellML document to SBML and return any warnings. */
export function cellmlToSbml(module, xml) {
  return invoke(module, "convert_cellml_to_sbml", xml);
}

/** Convert an SBML document to CellML, using name if the model has no id. */
export function sbmlToCellml(module, xml, name) {
  return invoke(module, "convert_sbml_to_cellml", xml, name);
}
