import { MAX_SEQUENCE_LENGTH, type Sequence, type View } from "../engine/lyapunov";
import type { ColorScheme } from "./colorSchemes";

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

// Same algorithm as lyapunov() in engine/lyapunov.ts, one pixel per (a, b)
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec4 uView;            // aMin, aMax, bMin, bMax
uniform int uSeq[${MAX_SEQUENCE_LENGTH}];
uniform int uSeqLen;
uniform int uWarmup;
uniform int uIters;
uniform vec3 uEdge, uStable, uDeep, uChaos;
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float a = mix(uView.x, uView.y, uv.x);
  float b = mix(uView.z, uView.w, uv.y);
  float x = 0.5;
  float sum = 0.0;
  int si = 0;
  int total = uWarmup + uIters;
  for (int n = 0; n < total; n++) {
    float r = uSeq[si] == 0 ? a : b;
    si = si + 1 == uSeqLen ? 0 : si + 1;
    if (n >= uWarmup) sum += log(max(abs(r * (1.0 - 2.0 * x)), 1e-7));
    x = r * x * (1.0 - x);
  }
  float l = sum / float(uIters);
  vec3 col;
  if (l < 0.0) {
    float t = clamp(-l / 1.5, 0.0, 1.0);
    col = t < 0.5 ? mix(uEdge, uStable, sqrt(t * 2.0)) : mix(uStable, uDeep, (t - 0.5) * 2.0);
  } else {
    col = mix(uEdge, uChaos, sqrt(clamp(l / 0.7, 0.0, 1.0)));
  }
  outColor = vec4(col, 1.0);
}`;

export interface RenderParams {
  view: View;
  sequence: Sequence;
  iterations: number;
  scheme: ColorScheme;
}

/** Draws Lyapunov fractals with a WebGL2 fragment shader. */
export class FractalRenderer {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2");
    if (!gl) throw new Error("WebGL2 is not available in this browser.");
    this.gl = gl;
    this.program = this.link(VERTEX, FRAGMENT);
    gl.useProgram(this.program);

    // A single quad covering the canvas
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.program, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const name of ["uRes", "uView", "uSeq", "uSeqLen", "uWarmup", "uIters", "uEdge", "uStable", "uDeep", "uChaos"]) {
      this.uniforms[name] = gl.getUniformLocation(this.program, name);
    }
  }

  render({ view, sequence, iterations, scheme }: RenderParams) {
    const { gl, uniforms: u } = this;
    const { width, height } = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(u.uRes, width, height);
    gl.uniform4f(u.uView, view.aMin, view.aMax, view.bMin, view.bMax);
    const seq = new Int32Array(MAX_SEQUENCE_LENGTH);
    seq.set(sequence);
    gl.uniform1iv(u.uSeq, seq);
    gl.uniform1i(u.uSeqLen, sequence.length);
    gl.uniform1i(u.uWarmup, Math.round(iterations / 4));
    gl.uniform1i(u.uIters, iterations);
    gl.uniform3fv(u.uEdge, scheme.edge);
    gl.uniform3fv(u.uStable, scheme.stable);
    gl.uniform3fv(u.uDeep, scheme.deep);
    gl.uniform3fv(u.uChaos, scheme.chaos);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private link(vsSource: string, fsSource: string): WebGLProgram {
    const gl = this.gl;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Link error");
    return program;
  }
}
