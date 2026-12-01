// Build stamp and GPU description, shown in the settings menu so a user can confirm they run the latest
// deployment and tell us which graphics card renders the scene.

/** Short git commit hash of this build (injected by vite.config.ts). */
export const BUILD_COMMIT = __BUILD_COMMIT__
/** ISO time this build was made (injected by vite.config.ts). */
export const BUILD_TIME = __BUILD_TIME__
/** Unique id of this build, also published as /version.json by the deployment. */
export const BUILD_ID = __BUILD_ID__

let gpu = ''

/** Records the GPU behind a WebGL context: the unmasked renderer string where the browser exposes it. */
export function recordGpu(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '')
  } catch {
    gpu = ''
  }
}

/** The GPU description recorded by recordGpu, or '' before the 3D scene has started. */
export function gpuName() {
  return gpu
}
