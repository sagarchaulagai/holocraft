// Small orthographic WebGL2 renderer. The same buffers drive the shaded
// view, the light's depth map and the layer-picking pass.
(() => {
  "use strict";
  const vertex = `#version 300 es
    layout(location = 0) in vec3 position;
    layout(location = 1) in vec2 uv;
    layout(location = 2) in vec3 normal;
    layout(location = 3) in float layer;
    layout(location = 4) in float shade;
    uniform mat4 camera;
    uniform vec3 anchor, anchorSize;
    centroid out vec2 texCoord;
    out vec3 world, N;
    out float light;
    flat out float level;

    void main() {
      world = layer < 0.0 ? position * anchorSize + anchor : position;
      gl_Position = camera * vec4(world, 1.0);
      texCoord = uv;
      N = normal;
      light = shade;
      level = layer;
    }`;

  const shadow = `
    uniform highp sampler2DShadow depthMap;
    uniform mat4 sun;
    float shadowAt(vec3 p, float softness) {
      vec3 coord = (sun * vec4(p, 1.0)).xyz * 0.5 + 0.5;
      if (any(greaterThan(abs(coord - 0.5), vec3(0.5)))) return 1.0;
      float sum = 0.0;
      for (int i = -1; i <= 1; i++) {
        for (int j = -1; j <= 1; j++) {
          vec2 samplePoint = coord.xy + vec2(i, j) * softness;
          sum += texture(depthMap, vec3(samplePoint, coord.z - 0.00045));
        }
      }
      return sum / 9.0;
    }`;

  const fragment =
    `#version 300 es
    precision highp float;
    uniform sampler2D sheet;
    uniform vec3 dye;
    uniform vec4 paint;
    uniform int pass;
    in vec3 world, N;
    centroid in vec2 texCoord;
    in float light;
    flat in float level;
    out vec4 color;
  ` +
    shadow +
    `

    void main() {
      vec4 albedo = level < 0.0 ? vec4(dye, 1.0) : texture(sheet, texCoord);
      if (paint.a > 0.0 && level >= 0.0) {
        vec2 edge = min(texCoord, 1.0 - texCoord);
        albedo = vec4(paint.rgb * (min(edge.x, edge.y) < 0.055 ? 0.80 : 1.0), paint.a);
      }
      if (albedo.a < 0.01) discard;
      // Picking stores the layer in red and green. Zero means empty space.
      if (pass == 1) {
        float layerId = level + 1.0;
        color = vec4(mod(layerId, 256.0) / 255.0, floor(layerId / 256.0) / 255.0, 0.0, 1.0);
        return;
      }

      // An uploaded atlas can contain glass and solid faces in the same
      // draw. Finish opaque surfaces before blending the translucent pixels.
      if ((pass == 2) != (albedo.a < 0.999)) discard;
      float direct = max(0.0, dot(normalize(vec3(-0.43, 1.0, 0.63)), N));
      float visibility = shadowAt(world + 0.04 * N, 0.0006);
      vec3 sky = vec3(0.65, 0.70, 0.79) + 0.14 * N.y + 0.055 * N.z;
      vec3 value = albedo.rgb * (sky + vec3(0.49, 0.43, 0.34) * direct * visibility) * light;
      if (light > 1.2) value = albedo.rgb * 1.18;
      color = vec4(value, albedo.a);
    }`;

  const depth = `#version 300 es
    precision highp float;
    uniform sampler2D sheet;
    centroid in vec2 texCoord;

    void main() {
      if (texture(sheet, texCoord).a < 0.55) discard;
    }`;

  const full = `#version 300 es
    out vec2 clip;

    void main() {
      clip = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
      gl_Position = vec4(clip, 1.0, 1.0);
    }`;

  const floor =
    `#version 300 es
    precision highp float;
    in vec2 clip;
    uniform mat4 inverseCamera;
    uniform vec3 center;
    uniform float grid, extent, dark;
    out vec4 color;
  ` +
    shadow +
    `

    void main() {
      vec3 o = (inverseCamera * vec4(clip, 0.0, 1.0)).xyz;
      vec3 ray = inverseCamera[2].xyz;
      vec3 p = o - ray * (o.y + 0.18) / ray.y;
      vec2 delta = p.xz - center.xz;
      float fade = 1.0 - smoothstep(0.25, 1.2, length(clip * vec2(0.78, 1.0)));
      vec2 edge = abs(fract(p.xz + 0.5) - 0.5) / max(fwidth(p.xz), vec2(0.001));
      float lines = 1.0 - min(1.0, min(edge.x, edge.y));
      float ground = 1.0 - shadowAt(p, 0.006);
      float contact = exp(-4.0 * dot(delta, delta) / (extent * extent));
      float a = grid * lines * 0.136 * fade;
      float shade = ground * 0.19 + contact * 0.21;
      color = vec4(mix(vec3(0.24, 0.39, 0.64) * (a + shade), vec3(0.5, 0.65, 0.92) * a, dark), a + shade);
    }`;

  function matrix(a, b, center, w, h, z, pan = [0, 0]) {
    const sa = Math.sin(a),
      ca = Math.cos(a),
      sb = Math.sin(b),
      cb = Math.cos(b);
    const axes = [
      [ca, 0, -sa],
      [-sa * sb, cb, -ca * sb],
      [-sa * cb, -sb, -ca * cb],
    ];
    const scale = [2 / w, 2 / h, 1 / z],
      move = [(2 * pan[0]) / w, (-2 * pan[1]) / h, 0];
    const forward = new Float32Array(16),
      inverse = new Float32Array(16);
    forward[15] = inverse[15] = 1;
    for (let i = 0; i < 3; i++) {
      forward[12 + i] = move[i];
      inverse[12 + i] = center[i];
      for (let j = 0; j < 3; j++) {
        forward[4 * j + i] = axes[i][j] * scale[i];
        inverse[4 * j + i] = axes[j][i] / scale[j];
        forward[12 + i] -= forward[4 * j + i] * center[j];
        inverse[12 + i] -= inverse[4 * j + i] * move[j];
      }
    }
    return { forward, inverse };
  }
  function renderer(gl) {
    function program(vs, fs) {
      const p = gl.createProgram();
      for (const [src, type] of [
        [vs, gl.VERTEX_SHADER],
        [fs, gl.FRAGMENT_SHADER],
      ]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
        gl.deleteShader(s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      const uniforms = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const name = gl.getActiveUniform(p, i).name;
        uniforms[name] = gl.getUniformLocation(p, name);
      }
      return { p, ...uniforms };
    }
    const scene = program(vertex, fragment),
      cast = program(vertex, depth),
      ground = program(full, floor);
    const target = gl.TEXTURE_2D;
    function texture(filter) {
      const tex = gl.createTexture();
      gl.bindTexture(target, tex);
      for (const a of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(target, a, filter);
      for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(target, a, gl.CLAMP_TO_EDGE);
      return tex;
    }
    const tiles = texture(gl.NEAREST),
      atlas = texture(gl.NEAREST);
    gl.texImage2D(target, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const white = texture(gl.NEAREST);
    gl.texImage2D(
      target,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 255, 255])
    );
    const depthMap = texture(gl.LINEAR),
      res = 1536;
    gl.texImage2D(
      target,
      0,
      gl.DEPTH_COMPONENT24,
      res,
      res,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null
    );
    gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, target, depthMap, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("Depth map unavailable");
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let current;
    function upload(mesh) {
      current = mesh;
      gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
      let start = 0;
      [3, 2, 3, 1, 1].forEach((n, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, mesh.stride * 4, start * 4);
        start += n;
      });
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(target, tiles);
      gl.texImage2D(
        target,
        0,
        gl.RGBA,
        mesh.tiles.size,
        mesh.tiles.size,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        mesh.tiles.data
      );
      if (mesh.image) {
        gl.bindTexture(target, atlas);
        gl.texImage2D(target, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mesh.image);
      }
    }
    let lastShadow;
    return (mesh, guide, view, pick) => {
      const { width, height } = gl.canvas,
        { zoom, a, b, pan, ratio } = view;
      const [w, h, d] = mesh.size,
        center = [w / 2, h / 2, d / 2],
        extent = Math.hypot(w, h, d);
      const scale =
        zoom *
        (mesh.smart && guide.focus
          ? Math.min(width, height) / ratio / 11
          : Math.max(
              1,
              Math.min(
                (width / ratio - 55) / (w * 0.86 + d * 0.52),
                (height / ratio - (view.compact ? 85 : 148)) /
                  (h * 0.89 + (w * 0.52 + d * 0.86) * 0.45)
              )
            ));
      // Keep the selected floor above the layer controls on narrow screens.
      const focus = center.slice();
      if (mesh.smart && guide.focus) {
        const ids = guide.plan.steps[guide.cursor].ids;
        const [x, y, z] = ["x", "y", "z"].map((k) => {
          const points = ids.map((i) => guide.scene.blocks[i][k]);
          return (Math.min(...points) + Math.max(...points)) / 2;
        });
        const [u, v] = [
          [x, z],
          [w - 1 - z, x],
          [w - 1 - x, d - 1 - z],
          [z, d - 1 - x],
        ][guide.turn];
        focus.splice(0, 3, u + 0.5, y + 0.5, v + 0.5);
      }
      if (guide.mode === "slice") focus[1] = guide.layer + 0.5;
      if (guide.mode === "upto") focus[1] = (guide.layer + 1) / 2;
      const lift =
        mesh.smart && guide.focus ? 16 / scale : guide.mode === "all" ? h * 0.052 : 18 / scale;
      const camera = matrix(
        a,
        b,
        focus,
        width / ratio / scale,
        height / ratio / scale,
        extent * 3,
        [pan[0] / scale, pan[1] / scale - lift]
      );
      const sun = matrix(
        Math.atan2(-0.43, 0.63),
        Math.atan2(1, Math.hypot(0.43, 0.63)),
        center,
        extent,
        extent,
        extent
      ).forward;
      const shadowKey = mesh.smart
        ? JSON.stringify([guide.cursor, guide.previewItem, guide.smart, [...guide.confirmed]])
        : guide.mode + guide.layer;
      const colors = {};
      if (mesh.smart)
        for (const role of Object.keys(guide.smart.colors))
          colors[role] = HC.smartGuide.rgba(guide.smart, role).map((n) => n / 255);
      const update = current !== mesh || lastShadow !== shadowKey;
      if (current !== mesh) upload(mesh);
      function draw(translucent = false, casting = false) {
        gl.activeTexture(gl.TEXTURE0);
        let bound;
        for (const r of mesh.ranges) {
          const overlay = r.kind !== "texture";
          if (overlay) {
            const role = HC.smartGuide.role(r, guide.cursor, guide.confirmed, guide.smart);
            if (!role || role === "texture" || (casting && colors[role][3] < 0.5)) continue;
            if (guide.previewItem && (r.kind === "edge" || r.kind === "warn")) continue;
            if (!casting) {
              if (!pick && translucent !== colors[role][3] < 0.999) continue;
              gl.uniform4fv(scene.paint, colors[role]);
            }
          } else {
            if (translucent && !r.atlas && !r.glass) continue;
            if (mesh.smart) {
              if (
                r.step !== guide.cursor ||
                guide.confirmed.has(r.step) ||
                (guide.previewItem && guide.previewItem !== r.focus)
              )
                continue;
              if (!casting) gl.uniform4f(scene.paint, 0, 0, 0, 0);
            } else if (!HC.visible(r.layer, guide)) continue;
          }
          const tex = overlay ? white : r.atlas ? atlas : tiles;
          if (bound !== tex) gl.bindTexture(target, (bound = tex));
          gl.drawArrays(gl.TRIANGLES, r.start, r.count);
        }
      }
      if (update) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.viewport(0, 0, res, res);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.useProgram(cast.p);
        gl.uniformMatrix4fv(cast.camera, false, sun);
        draw(false, true);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        lastShadow = shadowKey;
      }
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(target, depthMap);
      if (!pick && b > 0) {
        gl.useProgram(ground.p);
        gl.uniformMatrix4fv(ground.inverseCamera, false, camera.inverse);
        gl.uniformMatrix4fv(ground.sun, false, sun);
        gl.uniform1i(ground.depthMap, 1);
        gl.uniform3fv(ground.center, center);
        gl.uniform1f(ground.grid, +view.grid);
        gl.uniform1f(ground.dark, +view.dark);
        gl.uniform1f(ground.extent, Math.max(w, d));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.useProgram(scene.p);
      gl.uniform4f(scene.paint, 0, 0, 0, 0);
      gl.uniformMatrix4fv(scene.camera, false, camera.forward);
      gl.uniformMatrix4fv(scene.sun, false, sun);
      gl.uniform1i(scene.depthMap, 1);
      gl.uniform1i(scene.pass, pick ? 1 : 0);
      gl.enable(gl.DEPTH_TEST);
      if (!pick) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      draw();
      if (view.anchor) {
        gl.uniform3fv(
          scene.anchor,
          guide.offset.map((n, i) => -n + (i === 1 ? 0 : 0.09))
        );
        gl.uniform3fv(scene.anchorSize, view.knot ? [0.46, 0.5, 0.46] : [0.82, 0.28, 0.82]);
        const color = view.knot ? "bc7d48" : HC.paint(guide.dye + "_wool");
        gl.uniform3fv(
          scene.dye,
          color.match(/../g).map((n) => parseInt(n, 16) / 255)
        );
        gl.drawArrays(gl.TRIANGLES, mesh.anchor, 36);
      }
      if (!pick) {
        gl.uniform1i(scene.pass, 2);
        gl.depthMask(!!mesh.smart);
        draw(true);
        gl.depthMask(true);
      }
      if (pick) {
        const pixel = new Uint8Array(4);
        gl.readPixels(
          Math.floor(pick[0] * ratio),
          height - 1 - Math.floor(pick[1] * ratio),
          1,
          1,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixel
        );
        return pixel[0] + 256 * pixel[1] - 1;
      }
    };
  }
  HC.viewport = renderer;
})();
