// Geometry and texture builders. The lookup tables are in render/data/.
(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all) __defProp(target, name, { get: all[name], enumerable: true });
  };

  // meta
  var doNothing = (x) => x;
  var tuple = (x) => x;
  function createCustomError(name) {
    return class extends Error {
      // can't have a base class that has this.name = new.target.name because esbuild will rename them... :(
      constructor(message) {
        super(message);
        this.name = name;
      }
    };
  }
  var UserError = createCustomError("UserError");

  // arrays
  function conditionallyGroup(arr, conditionFunc) {
    let res = tuple([[], []]);
    arr.forEach((el) => {
      res[+conditionFunc(el)].push(el);
    });
    return res;
  }

  // math
  var {
    min,
    max,
    sign,
    floor,
    ceil,
    sqrt,
    round,
    abs,
    PI: pi,
    exp,
    log: ln,
    sin,
    cos,
    tan,
    hypot,
  } = Math;
  function rotate([x, y], angle) {
    let c = cos(angle);
    let s = sin(angle);
    return [x * c - y * s, x * s + y * c];
  }
  function rotateDeg(p, deg) {
    return rotate(p, (deg * pi) / 180);
  }
  function mulMat4([[a, b, c, d], [e, f, g, h], [i, j, k, l], [m, n, o, p]], [x, y, z, w = 1]) {
    return [
      a * x + b * y + c * z + d * w,
      e * x + f * y + g * z + h * w,
      i * x + j * y + k * z + l * w,
      m * x + n * y + o * z + p * w,
    ];
  }

  // containers
  function stringifyJsonBigIntSafe(value) {
    return JSON.stringify(value, (_, x) =>
      typeof x == "bigint" ? (JSON.rawJSON ?? doNothing)(x.toString()) : x
    );
  }
  var CoupleSet = class {
    /** @readonly @type {[A, B][]} */
    #values = [];
    /** @readonly @type {Map<A, Map<B, number>>} */
    #val0s = new Map();
    /**
     * Adds a value and returns the index of it in the set.
     * @param {[A, B]} value
     * @returns {number}
     */
    add(value) {
      let val1s = this.#val0s.get(value[0]);
      if (!val1s) {
        val1s = new Map();
        this.#val0s.set(value[0], val1s);
      }
      if (val1s.has(value[1])) {
        return val1s.get(value[1]);
      }
      val1s.set(value[1], this.#values.length);
      this.#values.push(value);
      return this.#values.length - 1;
    }
    get values() {
      return this.#values;
    }
  };
  var TripleSet = class {
    /** @readonly @type {[A, B, C][]} */
    #values = [];
    /** @readonly @type {Map<A, Map<B, Map<C, number>>>} */
    #val0s = new Map();
    /**
     * Adds a value and returns the index of it in the set.
     * @param {[A, B, C]} value
     * @returns {number}
     */
    add(value) {
      let val1s = this.#val0s.get(value[0]);
      if (!val1s) {
        val1s = new Map();
        this.#val0s.set(value[0], val1s);
      }
      let val2s = val1s.get(value[1]);
      if (!val2s) {
        val2s = new Map();
        val1s.set(value[1], val2s);
      }
      if (val2s.has(value[2])) {
        return val2s.get(value[2]);
      }
      val2s.set(value[2], this.#values.length);
      this.#values.push(value);
      return this.#values.length - 1;
    }
    get values() {
      return this.#values;
    }
  };
  var JSONSet = class {
    /** @readonly @type {(value: T) => string} */
    stringify = stringifyJsonBigIntSafe;
    /** @readonly @type {Set<string>} */
    #set = new Set();
    /** @readonly @type {Map<string, number>} */
    #indices = new Map();
    /** @type {T[]} */
    #actualValues = [];
    /** @param {T[]} [values] */
    constructor(values) {
      values?.forEach((value) => this.add(value));
    }
    /**
     * Not part of regular sets! Constant time indexing.
     * @param {T} value
     */
    indexOf(value) {
      return this.#indices.get(this.stringify(value));
    }
    /** @param {T} value */
    add(value) {
      let stringifiedValue = this.stringify(value);
      if (!this.#indices.has(stringifiedValue)) {
        this.#indices.set(stringifiedValue, this.size);
        this.#actualValues.push(structuredClone(value));
      }
      return this.#set.add(stringifiedValue);
    }
    /** @param {T} value */
    has(value) {
      return this.#set.has(this.stringify(value));
    }
    clear() {
      this.#indices.clear();
      this.#actualValues = [];
      this.#set.clear();
    }
    [Symbol.iterator]() {
      return this.#actualValues.values();
    }
    *entries() {
      for (let value of this.#actualValues) {
        yield tuple([value, value]);
      }
    }
    keys() {
      return this[Symbol.iterator]();
    }
    values() {
      return this[Symbol.iterator]();
    }
    get size() {
      return this.#set.size;
    }
  };
  var JSONMap = class {
    // very barebones
    /** @readonly @type {(key: K) => string} */
    stringify = stringifyJsonBigIntSafe;
    /** @readonly @type {Map<string, V>} */
    #entries = new Map();
    /**
     * @param {[K, V][]} [entries]
     * @param {(key: K) => string} [stringifyFunc]
     */
    constructor(entries, stringifyFunc) {
      if (stringifyFunc) {
        this.stringify = stringifyFunc;
      }
      entries?.forEach(([key, value]) => this.set(key, value));
    }
    /** @param {K} key */
    get(key) {
      return this.#entries.get(this.stringify(key));
    }
    /** @param {K} key */
    has(key) {
      return this.#entries.has(this.stringify(key));
    }
    /**
     * @param {K} key
     * @param {V} value
     */
    set(key, value) {
      return this.#entries.set(this.stringify(key), value);
    }
    clear() {
      this.#entries.clear();
    }
    get size() {
      return this.#entries.size;
    }
  };
  var PatternMap = class {
    /** @readonly @type {string | undefined} */
    #stringDelimiter;
    /** @readonly @type {Map<string, V>} */
    #stringEntries = new Map();
    /** @readonly @type {[RegExp, V][]} */
    #patterns = [];
    /**
     * @param {Iterable<[string, V]>} [entries]
     * @param {string} [stringDelimiter] If present, keys will be split by this substring and treated individually.
     */
    constructor(entries = [], stringDelimiter) {
      this.#stringDelimiter = stringDelimiter;
      Array.from(entries).forEach(([key, value]) => this.set(key, value));
    }
    /**
     * @param {string} key
     * @param {V} value
     */
    set(key, value) {
      key.split(this.#stringDelimiter).forEach((k) => {
        if (k.startsWith("/") && k.endsWith("/")) {
          this.#patterns.push([new RegExp(k.slice(1, -1)), value]);
        } else {
          this.#stringEntries.set(k, value);
        }
      });
    }
    /** @param {string} key */
    get(key) {
      return (
        this.#stringEntries.get(key) ?? this.#patterns.find(([pattern]) => pattern.test(key))?.[1]
      );
    }
  };

  // coordinates
  function getGeoSpaceBlockPos([x, y, z]) {
    return [-16 * x - 8, 16 * y, 16 * z - 8];
  }

  // vec2
  var vec2_exports = {};
  __export(vec2_exports, {
    add: () => add,
    equals: () => equals,
    sub: () => sub,
  });
  function add(a, b) {
    return [a[0] + b[0], a[1] + b[1]];
  }
  function sub(a, b) {
    return [a[0] - b[0], a[1] - b[1]];
  }
  function equals(a, b) {
    return a[0] == b[0] && a[1] == b[1];
  }

  // vec3
  var vec3_exports = {};
  __export(vec3_exports, {
    add: () => add2,
    crossProduct: () => crossProduct,
    mul: () => mul,
    normalize: () => normalize,
    stringify: () => stringify,
    sub: () => sub2,
    toFixed: () => toFixed,
  });
  function add2(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  }
  function sub2(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }
  function mul(vec, factor) {
    return [vec[0] * factor, vec[1] * factor, vec[2] * factor];
  }
  function crossProduct(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function normalize(vec) {
    return mul(vec, 1 / hypot(...vec));
  }
  function toFixed(vec, decimals) {
    let power = 10 ** decimals;
    return [
      round(vec[0] * power) / power,
      round(vec[1] * power) / power,
      round(vec[2] * power) / power,
    ];
  }
  function stringify(vec) {
    return `(${vec[0]}, ${vec[1]}, ${vec[2]})`;
  }

  // utils.js
  function hexColorToClampedTriplet(hexColor) {
    let [, r, g, b] = hexColor.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
    return tuple([r, g, b]).map((x) => parseInt(x, 16) / 255);
  }

  // BlockGeoMaker.js
  var BlockGeoMaker = class {
    /** @readonly @type {RendererConfig} */
    config;
    textureRefs = new JSONSet();
    /** @readonly @type {EntityGeoMaker} */
    #entityGeoMaker;
    /** @readonly @type {Data.BlockShapes["individualBlocks"]} */
    #individualBlockShapes;
    /** @readonly @type {[RegExp, string][]} */
    #blockShapePatterns;
    /** @readonly @type {Data.BlockShapeGeos} */
    #blockShapeGeos;
    /** @readonly @type {Data.BlockEigenvariants} */
    #eigenvariants;
    /** @readonly @type {Data.Rotation} */
    #globalBlockStateRotations;
    /** @readonly @type {Map<string, Data.Rotation>} */
    #blockShapeBlockStateRotations = new Map();
    /** @readonly @type {Map<string, Data.Rotation>} */
    #blockNameBlockStateRotations = new Map();
    /** @readonly @type {Data.BlockStateVariants} */
    #globalBlockStateTextureVariants;
    /** @readonly @type {Map<string, Data.BlockStateVariants>} */
    #blockShapeBlockStateTextureVariants = new Map();
    /** @readonly @type {PatternMap<Data.BlockStateVariants>} */
    #blockNameBlockStateTextureVariants;
    /** @readonly @type {Map<string, string>} */
    #cachedBlockShapes = new Map();
    /**
     * @param {RendererConfig} config
     * @param {EntityGeoMaker} entityGeoMaker
     * @param {Data.BlockShapes} blockShapes
     * @param {Data.BlockShapeGeos} blockShapeGeos
     * @param {Data.BlockStateDefinitions} blockStateDefs
     * @param {Data.BlockEigenvariants} eigenvariants
     */
    constructor(
      config,
      entityGeoMaker,
      blockShapes,
      blockShapeGeos,
      blockStateDefs,
      eigenvariants
    ) {
      this.config = config;
      this.#entityGeoMaker = entityGeoMaker;
      this.#individualBlockShapes = blockShapes.individualBlocks;
      this.#blockShapePatterns = Object.entries(blockShapes.patterns).map(([rule, blockShape]) => [
        new RegExp(rule),
        blockShape,
      ]);
      this.#blockShapeGeos = blockShapeGeos;
      this.#eigenvariants = eigenvariants;
      this.#globalBlockStateRotations = blockStateDefs.rotations["*"];
      Object.entries(blockStateDefs.rotations.blockShapes ?? {}).forEach(
        ([blockShapes2, rotationDefs]) => {
          blockShapes2.split(",").forEach((blockShape) => {
            this.#blockShapeBlockStateRotations.set(blockShape, rotationDefs);
          });
        }
      );
      Object.entries(blockStateDefs.rotations.blockNames ?? {}).forEach(
        ([blockNames, rotationDefs]) => {
          blockNames.split(",").forEach((blockName) => {
            this.#blockNameBlockStateRotations.set(blockName, rotationDefs);
          });
        }
      );
      this.#globalBlockStateTextureVariants = blockStateDefs.textureVariants["*"];
      Object.entries(blockStateDefs.textureVariants.blockShapes ?? {}).forEach(
        ([blockShapes2, textureVariantDefs]) => {
          blockShapes2.split(",").forEach((blockShape) => {
            this.#blockShapeBlockStateTextureVariants.set(blockShape, textureVariantDefs);
          });
        }
      );
      this.#blockNameBlockStateTextureVariants = new PatternMap(
        Object.entries(blockStateDefs.textureVariants.blockNames ?? {}),
        ","
      );
    }
    /**
     * Makes poly mesh templates (unscaled) and their centers of mass from a block palette.
     * @param {Block[]} blockPalette
     * @returns {Promise<{ templates: PolyMeshTemplateFace[][], centersOfMass: Vec3[] }>}
     */
    async makePolyMeshTemplates(blockPalette) {
      let results = await Promise.all(
        blockPalette.map((block) => this.#makePolyMeshTemplate(block))
      );
      return {
        templates: results.map((result) => result.faces),
        centersOfMass: results.map((result) => result.centerOfMass),
      };
    }
    /**
     * Scales poly mesh template faces (with resolved UVs) towards their respective center of mass.
     * @template {PolyMeshTemplateFace | PolyMeshTemplateFaceWithUvs} T
     * @param {T[][]} polyMeshTemplatePalette
     * @param {Vec3[]} centersOfMass
     * @returns {T[][]}
     */
    scalePolyMeshTemplates(polyMeshTemplatePalette, centersOfMass) {
      return polyMeshTemplatePalette.map((faces, i) =>
        this.#scaleFaces(structuredClone(faces), centersOfMass[i])
      );
    }
    /**
     * Makes a poly mesh template (i.e. an array of poly mesh template faces) from a block. Texture UVs are unresolved, and are indices for the textureRefs property.
     * @param {Block} block
     * @returns {Promise<{ faces: PolyMeshTemplateFace[], centerOfMass: Vec3 }>}
     */
    async #makePolyMeshTemplate(block) {
      let blockName = block.name;
      let blockShape = this.#getBlockShape(blockName);
      let { faces, centerOfMass } = await this.#makePolyMeshTemplateFaces(block, blockShape);
      if (!faces) {
        return { faces: [], centerOfMass: [-1, -1, -1] };
      }
      if (blockShape.includes("<")) {
        blockShape = blockShape.slice(0, blockShape.indexOf("<"));
      }
      let rotation = this.#getBlockRotation(block, blockShape);
      if (rotation) {
        faces.forEach((face) => {
          face.normal = this.#applyEulerRotation(face.normal, rotation, [0, 0, 0]);
          face.vertices.forEach((vertex) => {
            vertex.pos = this.#applyEulerRotation(vertex.pos, rotation, [8, 8, 8]);
          });
        });
        centerOfMass = this.#applyEulerRotation(centerOfMass, rotation, [8, 8, 8]);
      }
      faces.forEach((face) => {
        if (face.fullbright) {
          face.normal = [0, 1, 0];
        } else {
          face.normal = vec3_exports.toFixed(face.normal, 4);
        }
        delete face.fullbright;
      });
      return { faces, centerOfMass };
    }
    /**
     * Gets the block shape for a specific block.
     * @param {string} blockName
     * @returns {string}
     */
    #getBlockShape(blockName) {
      if (this.#cachedBlockShapes.has(blockName)) {
        return this.#cachedBlockShapes.get(blockName);
      }
      let individualBlockShape = this.#individualBlockShapes[blockName];
      if (individualBlockShape) {
        return individualBlockShape;
      }
      let matchingBlockShape = this.#blockShapePatterns.find(([pattern]) =>
        pattern.test(blockName)
      )?.[1];
      let blockShape = matchingBlockShape ?? "block";
      this.#cachedBlockShapes.set(blockName, blockShape);
      return blockShape;
    }
    /**
     * Makes the poly mesh faces for a block.
     * @param {Block} block
     * @param {string} blockShape
     * @returns {Promise<{ faces?: (PolyMeshTemplateFace & { fullbright?: boolean })[], centerOfMass?: Vec3 }>}
     */
    async #makePolyMeshTemplateFaces(block, blockShape) {
      let specialTexture;
      if (blockShape.includes("<")) {
        [, blockShape, specialTexture] = blockShape.match(/^(\w+)<([\w\/]*)>$/);
      }
      let unfilteredCubes = structuredClone(this.#blockShapeGeos[blockShape]);
      if (!unfilteredCubes) {
        console.error(
          `Could not find geometry for block shape ${blockShape}; defaulting to "block"`
        );
        unfilteredCubes = structuredClone(this.#blockShapeGeos["block"]);
      }
      let filteredCubes = [];
      let allFaces = [];
      while (unfilteredCubes.length) {
        let cube = unfilteredCubes.shift();
        if ("if" in cube) {
          if (!this.#checkBlockStateConditional(cube["blockOverride"] ?? block, cube.if)) {
            continue;
          }
          delete cube.if;
        }
        if ("blockStates" in cube) {
          let blockOverride = structuredClone(block);
          for (let blockStateName in cube.blockStates) {
            if (typeof cube.blockStates[blockStateName] == "string") {
              cube.blockStates[blockStateName] = this.#interpolateInBlockValues(
                block,
                cube.blockStates[blockStateName],
                cube,
                specialTexture
              );
            }
          }
          blockOverride.states = { ...blockOverride.states, ...cube.blockStates };
          cube["blockOverride"] = blockOverride;
          delete cube.blockStates;
        }
        if ("terrainTexture" in cube) {
          cube.terrainTexture = this.#interpolateInBlockValues(
            cube["blockOverride"] ?? block,
            cube.terrainTexture,
            cube,
            specialTexture
          );
        }
        if ("copy" in cube) {
          if (cube.copy == blockShape) {
            console.error(`Cannot copy the same block shape: ${blockShape}`);
            continue;
          }
          let copiedCubes = structuredClone(this.#blockShapeGeos[cube.copy]);
          if (!copiedCubes) {
            console.error(
              `Could not find geometry for block shape ${blockShape}; defaulting to "block"`
            );
            copiedCubes = structuredClone(this.#blockShapeGeos["block"]);
          }
          let fieldsToCopy = Object.keys(cube).filter(
            (field) => !["copy", "rot", "pivot", "translate"].includes(field)
          );
          copiedCubes.forEach((copiedCube) => {
            if ("translate" in cube) {
              copiedCube.translate = vec3_exports.add(
                copiedCube.translate ?? [0, 0, 0],
                cube.translate
              );
            }
            fieldsToCopy.forEach((field) => {
              if (field == "flipTextureHorizontally" || field == "flipTextureVertically") {
                let facesInCopiedCube = new Set(copiedCube[field] ?? []);
                cube[field].forEach((face) => {
                  if (facesInCopiedCube.has(face)) {
                    facesInCopiedCube.delete(face);
                  } else {
                    facesInCopiedCube.add(face);
                  }
                });
                copiedCube[field] = Array.from(facesInCopiedCube);
              } else if (typeof copiedCube[field] == "object") {
                copiedCube[field] = { ...cube[field], ...copiedCube[field] };
              } else {
                copiedCube[field] ??= structuredClone(cube[field]);
              }
            });
            if ("rot" in cube) {
              if ("rot" in copiedCube) {
                copiedCube["extra_rots"] ??= [];
                copiedCube["extra_rots"].unshift({
                  rot: cube.rot,
                  pivot: cube.pivot ?? [8, 8, 8],
                });
              } else {
                copiedCube.rot = cube.rot;
                copiedCube.pivot = cube.pivot ?? copiedCube.pivot;
              }
            }
          });
          unfilteredCubes.push(...copiedCubes);
        } else if ("copyBlock" in cube) {
          let match = cube.copyBlock.match(/^entity\.(.+)$/);
          if (!match) {
            console.error(`Incorrect formatted copyBlock property: ${match}`);
            continue;
          }
          let blockEntityProperty = match[1];
          let blockToCopy = block.blockEntityData?.[blockEntityProperty];
          if (!blockToCopy) {
            console.error(
              `Cannot find block entity property ${blockEntityProperty} on block ${block.name}:`,
              block
            );
            continue;
          }
          blockToCopy.name = blockToCopy.name.replace(/^minecraft:/, "");
          if (this.config.IGNORED_BLOCKS.includes(blockToCopy.name)) {
            continue;
          }
          blockToCopy["#copied_via_copy_block"] = true;
          let newBlockShape = this.#getBlockShape(blockToCopy.name);
          let { faces: newFaces } = await this.#makePolyMeshTemplateFaces(
            blockToCopy,
            newBlockShape
          );
          if ("translate" in cube) {
            newFaces.forEach((face) => {
              for (let i = 0; i < 4; i++) {
                face.vertices[i].pos = vec3_exports.add(face.vertices[i].pos, cube.translate);
              }
            });
          }
          allFaces.push(...newFaces);
        } else if ("copyEntityModel" in cube) {
          unfilteredCubes.push(
            ...(await this.#entityGeoMaker.entityModelToCubes(cube.copyEntityModel))
          );
        } else {
          filteredCubes.push(cube);
        }
      }
      if (filteredCubes.length == 0) {
        return {};
      }
      let filteredCubesWithEasyProperties = filteredCubes.map((cube) =>
        this.#addEasyPropertyAccessors(cube)
      );
      let cubes = this.#optimizeGeometry(filteredCubesWithEasyProperties);
      cubes.sort((a, b) => a.w * a.h * a.d - b.w * b.h * b.d);
      let blockName = block.name;
      let variant = this.#getTextureVariant(block);
      let variantWithoutEigenvariant;
      let allCubesAreFlat = true;
      cubes.forEach((cube) => {
        let uv = this.#calculateUv(cube);
        if (abs(cube.w) < 1e-5) {
          ["east", "down", "up", "north", "south"].forEach((faceName) => delete uv[faceName]);
        }
        if (abs(cube.h) < 1e-5) {
          ["west", "east", "up", "north", "south"].forEach((faceName) => delete uv[faceName]);
        }
        if (abs(cube.d) < 1e-5) {
          ["west", "east", "down", "up", "south"].forEach((faceName) => delete uv[faceName]);
        }
        let cubeVariant;
        if ("variant" in cube) {
          cubeVariant = cube.variant;
        } else if (cube.ignoreEigenvariant) {
          if ("blockOverride" in cube) {
            cubeVariant = this.#getTextureVariant(cube.blockOverride, true);
          } else {
            if (variantWithoutEigenvariant == void 0) {
              variantWithoutEigenvariant = this.#getTextureVariant(block, true);
            }
            cubeVariant = variantWithoutEigenvariant;
          }
        } else if ("blockOverride" in cube) {
          cubeVariant = this.#getTextureVariant(cube.blockOverride);
        } else {
          cubeVariant = variant;
        }
        let texturesToFlipHorizontally = new Set(cube.flipTextureHorizontally);
        let texturesToFlipVertically = new Set(cube.flipTextureVertically);
        let faces = [];
        let textureSize = cube.textureSize ?? [16, 16];
        Object.entries(uv).forEach(([faceName, face]) => {
          let isSideFace = ["west", "east", "north", "south"].includes(faceName);
          let textureFace =
            cube.textures?.[faceName] ??
            (isSideFace ? cube.textures?.side : void 0) ??
            cube.textures?.["*"] ??
            faceName;
          if (textureFace == "none") {
            return;
          }
          textureFace = this.#interpolateInBlockValues(
            cube.blockOverride ?? block,
            textureFace,
            cube,
            specialTexture
          );
          let textureRef = {
            uv: face.uv.map((x, i) => x / textureSize[i]),
            uvSize: face.uvSize.map((x, i) => x / textureSize[i]),
            blockName,
            textureFace,
            variant: cubeVariant,
          };
          if (textureFace == "#tex") {
            if (specialTexture) {
              textureRef.texturePathOverride = specialTexture;
            } else {
              console.error(`No #tex for block ${blockName} and blockshape ${blockShape}!`);
            }
          } else if (/^textures\/.+[^/]$/.test(textureFace)) {
            textureRef.texturePathOverride = textureFace;
          } else {
            let terrainTextureOverride = cube.terrainTexture;
            if (terrainTextureOverride) {
              delete textureRef.blockName;
              delete textureRef.textureFace;
              textureRef.terrainTextureOverride = terrainTextureOverride;
            }
          }
          if ("texturePathOverride" in textureRef) {
            delete textureRef.blockName;
            delete textureRef.textureFace;
            delete textureRef.variant;
          }
          if ("tint" in cube) {
            let tint = cube.tint;
            tint = this.#interpolateInBlockValues(
              cube.blockOverride ?? block,
              tint,
              cube,
              specialTexture
            );
            if (tint[0] == "#") {
              textureRef.tint = hexColorToClampedTriplet(tint);
            } else {
              let colorCode = 2 ** 32 + Number(tint);
              textureRef.tint = [
                (colorCode >> 16) & 255,
                (colorCode >> 8) & 255,
                colorCode & 255,
              ].map((x) => x / 255);
            }
          }
          this.textureRefs.add(textureRef);
          let vertices = this.#getVertices(cube, faceName);
          let uvRot =
            cube.uvRot?.[faceName] ?? (isSideFace ? cube.uvRot?.side : void 0) ?? cube.uvRot?.["*"];
          if (uvRot) {
            while (uvRot >= 90) {
              [vertices[0].corner, vertices[1].corner, vertices[3].corner, vertices[2].corner] = [
                vertices[2].corner,
                vertices[0].corner,
                vertices[1].corner,
                vertices[3].corner,
              ];
              uvRot -= 90;
            }
            while (uvRot <= -90) {
              [vertices[2].corner, vertices[0].corner, vertices[1].corner, vertices[3].corner] = [
                vertices[0].corner,
                vertices[1].corner,
                vertices[3].corner,
                vertices[2].corner,
              ];
              uvRot += 90;
            }
          }
          let flipHorizontallyFactors = [
            texturesToFlipHorizontally.has(faceName),
            isSideFace && texturesToFlipHorizontally.has("side"),
            texturesToFlipHorizontally.has("*"),
            faceName == "down" || faceName == "up",
            // in MC the down/up faces are rotated 180 degrees compared to how they are in geometry; this can be faked by flipping both axes.
          ];
          let flipVerticallyFactors = [
            texturesToFlipVertically.has(faceName),
            isSideFace && texturesToFlipVertically.has("side"),
            texturesToFlipVertically.has("*"),
            faceName == "down" || faceName == "up",
          ];
          if ("boxUv" in cube) {
            flipHorizontallyFactors.push(faceName != "north" && faceName != "south");
            flipVerticallyFactors.push(faceName == "up");
          }
          let flipTextureHorizontally = flipHorizontallyFactors.reduce((a, b) => a != b, false);
          let flipTextureVertically = flipVerticallyFactors.reduce((a, b) => a != b, false);
          if (flipTextureHorizontally) {
            [vertices[0].corner, vertices[1].corner] = [vertices[1].corner, vertices[0].corner];
            [vertices[2].corner, vertices[3].corner] = [vertices[3].corner, vertices[2].corner];
          }
          if (flipTextureVertically) {
            [vertices[0].corner, vertices[2].corner] = [vertices[2].corner, vertices[0].corner];
            [vertices[1].corner, vertices[3].corner] = [vertices[3].corner, vertices[1].corner];
          }
          for (let i = 0; i < 4; i++) {
            let vertex = vertices[i];
            if ("rot" in cube) {
              vertex.pos = this.#applyEulerRotation(vertex.pos, cube.rot, cube.pivot ?? [8, 8, 8]);
            }
            cube["extra_rots"]
              ?.slice()
              ?.reverse()
              ?.forEach((extraRot) => {
                vertex.pos = this.#applyEulerRotation(vertex.pos, extraRot.rot, extraRot.pivot);
              });
            if ("translate" in cube) {
              vertex.pos = vec3_exports.add(vertex.pos, cube.translate);
            }
            if ("transform" in cube) {
              let transformed = mulMat4(cube.transform, vertex.pos);
              let newPos = vec3_exports.mul(
                [transformed[0], transformed[1], transformed[2]],
                1 / transformed[3]
              );
              vertex.pos = newPos;
            }
          }
          faces.push({
            normal: this.#getSurfaceNormal(vertices),
            textureRefI: this.textureRefs.indexOf(textureRef),
            vertices,
            fullbright: Boolean(cube.fullbright),
          });
        });
        if (faces.length == 1 && !("culled_faces" in cube)) {
          if (faces[0].normal[1] < 0) {
            faces[0].normal = vec3_exports.mul(faces[0].normal, -1);
          }
        } else {
          allCubesAreFlat = false;
        }
        allFaces.push(...faces);
      });
      if (allCubesAreFlat) {
        allFaces.forEach((face) => {
          face.fullbright = true;
        });
      }
      let centerOfMass = this.#calculateCenterOfMass(cubes);
      return {
        faces: allFaces,
        centerOfMass,
      };
    }
    /**
     * Gets the block rotation for an entire block based on block states.
     * @param {Block} block
     * @param {string} blockShape
     * @returns {Vec3 | null}
     */
    #getBlockRotation(block, blockShape) {
      let blockName = block.name;
      let blockShapeSpecificRotations = this.#blockShapeBlockStateRotations.get(blockShape);
      let blockNameSpecificRotations = this.#blockNameBlockStateRotations.get(blockName);
      let statesAndBlockEntityData = this.#getBlockStatesAndEntityDataEntries(block);
      let rotation = null;
      statesAndBlockEntityData.forEach(([blockStateName, blockStateValue]) => {
        let rotations =
          blockNameSpecificRotations?.[blockStateName] ??
          blockShapeSpecificRotations?.[blockStateName] ??
          this.#globalBlockStateRotations[blockStateName];
        if (!rotations) {
          return;
        }
        if (!(blockStateValue in rotations)) {
          console.error(
            `Block state value ${blockStateValue} for rotation block state ${blockStateName} not found on ${blockName}...`,
            block
          );
          return;
        }
        if (rotation) {
          rotation = vec3_exports.add(rotation, rotations[blockStateValue]);
        } else {
          rotation = rotations[blockStateValue];
        }
      });
      return rotation;
    }
    /**
     * Applies Euler rotations on a position in 3D space in the order X-Y-Z.
     * @param {Vec3} pos
     * @param {Vec3} rotation Angles in degrees
     * @param {Vec3} pivot
     * @returns {Vec3}
     */
    #applyEulerRotation(pos, rotation, pivot) {
      let res = vec3_exports.add(pos, vec3_exports.mul(pivot, -1));
      [res[1], res[2]] = rotateDeg([res[1], res[2]], -rotation[0]);
      [res[0], res[2]] = rotateDeg([res[0], res[2]], -rotation[1]);
      [res[0], res[1]] = rotateDeg([res[0], res[1]], -rotation[2]);
      res = vec3_exports.add(res, pivot);
      return res;
    }
    /**
     * Returns the entries of a block's states and block entity data (prefixed by `entity.`; only first-level properties are supported).
     * @param {Block} block
     * @returns {[string, any][]}
     */
    #getBlockStatesAndEntityDataEntries(block) {
      return [
        ...Object.entries(block.states ?? {}),
        ...Object.entries(block.blockEntityData ?? {}).map(([key, value]) => [
          `entity.${key}`,
          value,
        ]),
      ];
    }
    /**
     * Adds x/y/z/w/h/d properties to cubes for easy typing.
     * @param {Data.Cube} cube
     * @returns {CubeWithEasyProperties}
     */
    #addEasyPropertyAccessors(cube) {
      return {
        ...cube,
        get x() {
          return this.pos[0];
        },
        set x(x) {
          this.pos[0] = x;
        },
        get y() {
          return this.pos[1];
        },
        set y(y) {
          this.pos[1] = y;
        },
        get z() {
          return this.pos[2];
        },
        set z(z) {
          this.pos[2] = z;
        },
        get w() {
          return this.size[0];
        },
        set w(w) {
          this.size[0] = w;
        },
        get h() {
          return this.size[1];
        },
        set h(d) {
          this.size[1] = d;
        },
        get d() {
          return this.size[2];
        },
        set d(h) {
          this.size[2] = h;
        },
      };
    }
    /**
     * Optimises geometries by merging adjacent cubes and culling hidden faces.
     * @param {CubeWithEasyProperties[]} cubes
     * @returns {CubeWithEasyProperties[]}
     */
    #optimizeGeometry(cubes) {
      let [unoptimizableCubes, optimizableCubes] = conditionallyGroup(
        cubes,
        (cube) => !("rot" in cube)
      );
      optimizableCubes.forEach((cube) => {
        if ("translate" in cube) {
          cube.pos = vec3_exports.add(cube.pos, cube.translate);
        }
      });
      let mergeableGroups = new Map(
        optimizableCubes.map((cube) => [cube, this.#getMergingGroup(cube)])
      );
      let mergedCubes = [];
      optimizableCubes.forEach((cube1) => {
        tryMerging: while (true) {
          for (let [i, cube2] of mergedCubes.entries()) {
            let mergeable = mergeableGroups.get(cube1) == mergeableGroups.get(cube2);
            if (this.#tryMergeCubesOneWayAndCullFaces(cube1, cube2, mergeable)) {
              Object.entries(cube1["culled_faces"] ?? {}).forEach(([faceName, preCullingValue]) => {
                if (preCullingValue) {
                  cube1.textures[faceName] = preCullingValue;
                } else {
                  delete cube1.textures[faceName];
                }
              });
              delete cube1["culled_faces"];
              mergedCubes.splice(i, 1);
              continue tryMerging;
            } else if (this.#tryMergeCubesOneWayAndCullFaces(cube2, cube1, mergeable)) {
              Object.entries(cube2["culled_faces"] ?? {}).forEach(([faceName, preCullingValue]) => {
                if (preCullingValue) {
                  cube2.textures[faceName] = preCullingValue;
                } else {
                  delete cube2.textures[faceName];
                }
              });
              delete cube2["culled_faces"];
              mergedCubes.splice(i, 1);
              cube1 = cube2;
              continue tryMerging;
            }
          }
          break;
        }
        mergedCubes.push(cube1);
      });
      mergedCubes.forEach((cube) => {
        if ("translate" in cube) {
          cube.pos = vec3_exports.sub(cube.pos, cube.translate);
        }
      });
      return [...unoptimizableCubes, ...mergedCubes];
    }
    /**
     * Returns a "merging group" for a cube. Cubes in the same merging group can be merged together. It doesn't affect face culling.
     * @param {CubeWithEasyProperties} cube
     * @returns {number | string}
     */
    #getMergingGroup(cube) {
      if (
        cube.disableMerging ||
        "translate" in cube ||
        "uv" in cube ||
        "uvSizes" in cube ||
        "uvRot" in cube ||
        "boxUv" in cube
      ) {
        return NaN;
      } else {
        return JSON.stringify([
          cube.textures,
          cube.textureSize,
          cube.blockOverride,
          cube.terrainTexture,
          cube.variant,
          cube.ignoreEigenvariant,
          cube.tint,
          cube.fullbright,
          cube.flipTextureHorizontally,
          cube.flipTextureVertically,
          cube.arrays,
        ]);
      }
    }
    /**
     * Unpurely tries to merge the second cube into the first if it is positively adjacent, and culls hidden faces if they are touching.
     * @param {CubeWithEasyProperties} cube1
     * @param {CubeWithEasyProperties} cube2
     * @param {boolean} mergeable If the cubes can be merged
     * @returns {boolean} If the second cube was merged into the first.
     */
    #tryMergeCubesOneWayAndCullFaces(cube1, cube2, mergeable) {
      if (cube1.x + cube1.w == cube2.x) {
        if (
          mergeable &&
          cube1.y == cube2.y &&
          cube1.z == cube2.z &&
          cube1.h == cube2.h &&
          cube1.d == cube2.d
        ) {
          cube1.w += cube2.w;
          return true;
        }
      } else if (cube1.y + cube1.h == cube2.y) {
        if (
          mergeable &&
          cube1.x == cube2.x &&
          cube1.z == cube2.z &&
          cube1.w == cube2.w &&
          cube1.d == cube2.d
        ) {
          cube1.h += cube2.h;
          return true;
        }
      } else if (cube1.z + cube1.d == cube2.z) {
        if (
          mergeable &&
          cube1.x == cube2.x &&
          cube1.y == cube2.y &&
          cube1.w == cube2.w &&
          cube1.h == cube2.h
        ) {
          cube1.d += cube2.d;
          return true;
        }
      }
      if (
        cube1.w == 0 ||
        cube1.h == 0 ||
        cube1.d == 0 ||
        cube2.w == 0 ||
        cube2.h == 0 ||
        cube2.d == 0
      ) {
        return false;
      }
      if (
        cube1.x < cube2.x &&
        cube1.x + cube1.w >= cube2.x &&
        cube1.x + cube1.w <= cube2.x + cube2.w
      ) {
        if (
          cube1.y >= cube2.y &&
          cube1.y + cube1.h <= cube2.y + cube2.h &&
          cube1.z >= cube2.z &&
          cube1.z + cube1.d <= cube2.z + cube2.d
        ) {
          cube1.textures ??= {};
          if (cube1.textures.west != "none") {
            cube1["culled_faces"] ??= {};
            cube1["culled_faces"].west = cube1.textures.west;
          }
          cube1.textures.west = "none";
        }
        if (
          cube2.y >= cube1.y &&
          cube2.y + cube2.h <= cube1.y + cube1.h &&
          cube2.z >= cube1.z &&
          cube2.z + cube2.d <= cube1.z + cube1.d
        ) {
          cube2.textures ??= {};
          if (cube2.textures.east != "none") {
            cube2["culled_faces"] ??= {};
            cube2["culled_faces"].east = cube2.textures.east;
          }
          cube2.textures.east = "none";
        }
      }
      if (
        cube1.y < cube2.y &&
        cube1.y + cube1.h >= cube2.y &&
        cube1.y + cube1.h <= cube2.y + cube2.h
      ) {
        if (
          cube1.x >= cube2.x &&
          cube1.x + cube1.w <= cube2.x + cube2.w &&
          cube1.z >= cube2.z &&
          cube1.z + cube1.d <= cube2.z + cube2.d
        ) {
          cube1.textures ??= {};
          if (cube1.textures.up != "none") {
            cube1["culled_faces"] ??= {};
            cube1["culled_faces"].up = cube1.textures.up;
          }
          cube1.textures.up = "none";
        }
        if (
          cube2.x >= cube1.x &&
          cube2.x + cube2.w <= cube1.x + cube1.w &&
          cube2.z >= cube1.z &&
          cube2.z + cube2.d <= cube1.z + cube1.d
        ) {
          cube2.textures ??= {};
          if (cube2.textures.down != "none") {
            cube2["culled_faces"] ??= {};
            cube2["culled_faces"].down = cube2.textures.down;
          }
          cube2.textures.down = "none";
        }
      }
      if (
        cube1.z < cube2.z &&
        cube1.z + cube1.d >= cube2.z &&
        cube1.z + cube1.d <= cube2.z + cube2.d
      ) {
        if (
          cube1.x >= cube2.x &&
          cube1.x + cube1.w <= cube2.x + cube2.w &&
          cube1.y >= cube2.y &&
          cube1.y + cube1.h <= cube2.y + cube2.h
        ) {
          cube1.textures ??= {};
          if (cube1.textures.south != "none") {
            cube1["culled_faces"] ??= {};
            cube1["culled_faces"].south = cube1.textures.south;
          }
          cube1.textures.south = "none";
        }
        if (
          cube2.x >= cube1.x &&
          cube2.x + cube2.w <= cube1.x + cube1.w &&
          cube2.y >= cube1.y &&
          cube2.y + cube2.h <= cube1.y + cube1.h
        ) {
          cube2.textures ??= {};
          if (cube2.textures.north != "none") {
            cube2["culled_faces"] ??= {};
            cube2["culled_faces"].north = cube2.textures.north;
          }
          cube2.textures.north = "none";
        }
      }
      return false;
    }
    /**
     * Gets the index of the variant to use in terrain_texture.json for a block.
     * @param {Block} block
     * @param {boolean} [ignoreEigenvariant]
     * @returns {number}
     */
    #getTextureVariant(block, ignoreEigenvariant = false) {
      let blockName = block.name;
      let eigenvariantExists = blockName in this.#eigenvariants;
      if (!ignoreEigenvariant && eigenvariantExists) {
        let variant2 = this.#eigenvariants[blockName];
        return variant2;
      } else if (ignoreEigenvariant && !eigenvariantExists) {
        console.warn(`Cannot ignore eigenvariant of ${blockName} as it doesn't exist!`);
      }
      if (!block.states && !block.blockEntityData) {
        return -1;
      }
      let blockShape = this.#getBlockShape(blockName);
      let statesAndBlockEntityData = this.#getBlockStatesAndEntityDataEntries(block);
      let blockShapeSpecificVariants = this.#blockShapeBlockStateTextureVariants.get(blockShape);
      if (blockShapeSpecificVariants?.["#exclusive_add"]) {
        let variant2 = 0;
        statesAndBlockEntityData.forEach(([blockStateName, blockStateValue]) => {
          if (blockStateName in blockShapeSpecificVariants) {
            let blockStateVariants = blockShapeSpecificVariants[blockStateName];
            if (!(blockStateValue in blockStateVariants)) {
              console.error(
                `Block state value ${blockStateValue} for texture-variating block state ${blockStateName} not found on ${blockName}...`,
                block
              );
              return;
            }
            variant2 += blockStateVariants[blockStateValue];
          }
        });
        return variant2;
      }
      let blockNameSpecificVariants = this.#blockNameBlockStateTextureVariants.get(blockName);
      if (blockNameSpecificVariants?.["#exclusive_add"]) {
        let variant2 = 0;
        statesAndBlockEntityData.forEach(([blockStateName, blockStateValue]) => {
          if (blockStateName in blockNameSpecificVariants) {
            let blockStateVariants = blockNameSpecificVariants[blockStateName];
            if (!(blockStateValue in blockStateVariants)) {
              console.error(
                `Block state value ${blockStateValue} for texture-variating block state ${blockStateName} not found...`
              );
              return;
            }
            variant2 += blockStateVariants[blockStateValue];
          }
        });
        return variant2;
      }
      let variant = -1;
      statesAndBlockEntityData.forEach(([blockStateName, blockStateValue]) => {
        let blockStateVariants =
          blockNameSpecificVariants?.[blockStateName] ??
          blockShapeSpecificVariants?.[blockStateName] ??
          this.#globalBlockStateTextureVariants[blockStateName];
        if (blockStateVariants == void 0) {
          return;
        }
        if (!(blockStateValue in blockStateVariants)) {
          console.error(
            `Block state value ${blockStateValue} for texture-variating block state ${blockStateName} not found...`
          );
          return;
        }
        let newVariant = blockStateVariants[blockStateValue];
        if (variant != -1) {
          console.warn(
            `Multiple texture-variating block states for block ${block.name}; using ${blockStateName}`
          );
        }
        variant = newVariant;
      });
      return variant;
    }
    /**
     * Calculates the UV for a cube.
     * @param {CubeWithEasyProperties} cube
     * @returns {CubeUv}
     */
    #calculateUv(cube) {
      if ("boxUv" in cube) {
        let boxUvSize = cube.boxUvSize ?? cube.size;
        let flipEastWest = !!cube.boxUvFlipEastWest;
        let uv = {
          up: {
            uv: [boxUvSize[2], 0],
            uvSize: [boxUvSize[0], boxUvSize[2]],
          },
          down: {
            uv: [boxUvSize[0] + boxUvSize[2], 0],
            uvSize: [boxUvSize[0], boxUvSize[2]],
          },
          west: {
            uv: [+flipEastWest * (boxUvSize[0] + boxUvSize[2]), boxUvSize[2]],
            uvSize: [boxUvSize[2], boxUvSize[1]],
          },
          north: {
            uv: [boxUvSize[2], boxUvSize[2]],
            uvSize: [boxUvSize[0], boxUvSize[1]],
          },
          east: {
            uv: [+!flipEastWest * (boxUvSize[0] + boxUvSize[2]), boxUvSize[2]],
            uvSize: [boxUvSize[2], boxUvSize[1]],
          },
          south: {
            uv: [boxUvSize[0] + boxUvSize[2] * 2, boxUvSize[2]],
            uvSize: [boxUvSize[0], boxUvSize[1]],
          },
        };
        Object.values(uv).forEach((face) => {
          face.uv = vec2_exports.add(face.uv, cube.boxUv);
        });
        return uv;
      } else {
        let westUvOffset = tuple([cube.z, 16 - cube.y - cube.h]);
        let eastUvOffset = tuple([16 - cube.z - cube.d, 16 - cube.y - cube.h]);
        let downUvOffset = tuple([16 - cube.x - cube.w, 16 - cube.z - cube.d]);
        let upUvOffset = tuple([16 - cube.x - cube.w, cube.z]);
        let northUvOffset = tuple([cube.x, 16 - cube.y - cube.h]);
        let southUvOffset = tuple([16 - cube.x - cube.w, 16 - cube.y - cube.h]);
        return {
          west: {
            uv: cube.uv?.west ?? cube.uv?.side ?? cube.uv?.["*"] ?? westUvOffset,
            uvSize: cube.uvSizes?.west ??
              cube.uvSizes?.side ??
              cube.uvSizes?.["*"] ?? [cube.d, cube.h],
          },
          east: {
            uv: cube.uv?.east ?? cube.uv?.side ?? cube.uv?.["*"] ?? eastUvOffset,
            uvSize: cube.uvSizes?.east ??
              cube.uvSizes?.side ??
              cube.uvSizes?.["*"] ?? [cube.d, cube.h],
          },
          down: {
            uv: cube.uv?.down ?? cube.uv?.["*"] ?? downUvOffset,
            uvSize: cube.uvSizes?.down ?? cube.uvSizes?.["*"] ?? [cube.w, cube.d],
          },
          up: {
            uv: cube.uv?.up ?? cube.uv?.["*"] ?? upUvOffset,
            uvSize: cube.uvSizes?.up ?? cube.uvSizes?.["*"] ?? [cube.w, cube.d],
          },
          north: {
            uv: cube.uv?.north ?? cube.uv?.side ?? cube.uv?.["*"] ?? northUvOffset,
            uvSize: cube.uvSizes?.north ??
              cube.uvSizes?.side ??
              cube.uvSizes?.["*"] ?? [cube.w, cube.h],
          },
          south: {
            uv: cube.uv?.south ?? cube.uv?.side ?? cube.uv?.["*"] ?? southUvOffset,
            uvSize: cube.uvSizes?.south ??
              cube.uvSizes?.side ??
              cube.uvSizes?.["*"] ?? [cube.w, cube.h],
          },
        };
      }
    }
    /**
     * Gets the default vertices for a cube and a specific face side.
     * @param {Data.Cube} cube
     * @param {Data.CardinalDirection} faceName
     * @returns {[PolyMeshTemplateVertex, PolyMeshTemplateVertex, PolyMeshTemplateVertex, PolyMeshTemplateVertex]}
     */
    #getVertices(cube, faceName) {
      let { pos, size } = cube;
      const cubeFaces = {
        west: tuple([
          [1, 1, 0],
          [1, 1, 1],
          [1, 0, 0],
          [1, 0, 1],
        ]),
        east: tuple([
          [0, 1, 1],
          [0, 1, 0],
          [0, 0, 1],
          [0, 0, 0],
        ]),
        down: tuple([
          [0, 0, 0],
          [1, 0, 0],
          [0, 0, 1],
          [1, 0, 1],
        ]),
        up: tuple([
          [0, 1, 1],
          [1, 1, 1],
          [0, 1, 0],
          [1, 1, 0],
        ]),
        north: tuple([
          [0, 1, 0],
          [1, 1, 0],
          [0, 0, 0],
          [1, 0, 0],
        ]),
        south: tuple([
          [1, 1, 1],
          [0, 1, 1],
          [1, 0, 1],
          [0, 0, 1],
        ]),
      };
      return cubeFaces[faceName].map(([a, b, c], i) => {
        return {
          pos: tuple([pos[0] + size[0] * a, pos[1] + size[1] * b, pos[2] + size[2] * c]),
          corner: i,
        };
      });
    }
    /**
     * Gets the surface normal for a specific face of a cube.
     * @param {[PolyMeshTemplateVertex, PolyMeshTemplateVertex, PolyMeshTemplateVertex, PolyMeshTemplateVertex]} vertices
     * @returns {Vec3}
     */
    #getSurfaceNormal(vertices) {
      let dir1 = vec3_exports.sub(vertices[1].pos, vertices[0].pos);
      let dir2 = vec3_exports.sub(vertices[2].pos, vertices[0].pos);
      let normal = vec3_exports.normalize(vec3_exports.crossProduct(dir1, dir2));
      return normal;
    }
    /**
     * Calculates the center of mass of some cubes, assuming mass = volume. If all cubes are flat it will take surface area for mass.
     * @param {CubeWithEasyProperties[]} cubes
     * @returns {Vec3}
     */
    #calculateCenterOfMass(cubes) {
      let center = tuple([0, 0, 0]);
      let totalMass = 0;
      cubes.forEach((cube) => {
        let mass = cube.w * cube.h * cube.d;
        totalMass += mass;
        let cubeCenter = vec3_exports.add(cube.pos, vec3_exports.mul(cube.size, 0.5));
        if ("rot" in cube) {
          cubeCenter = this.#applyEulerRotation(cubeCenter, cube.rot, cube.pivot ?? [8, 8, 8]);
        }
        center = vec3_exports.add(center, vec3_exports.mul(cubeCenter, mass));
      });
      if (totalMass == 0) {
        cubes.forEach((cube) => {
          let mass = max(cube.w, 1) * max(cube.h, 1) * max(cube.d, 1);
          totalMass += mass;
          let cubeCenter = vec3_exports.add(cube.pos, vec3_exports.mul(cube.size, 0.5));
          if ("rot" in cube) {
            cubeCenter = this.#applyEulerRotation(cubeCenter, cube.rot, cube.pivot ?? [8, 8, 8]);
          }
          center = vec3_exports.add(center, vec3_exports.mul(cubeCenter, mass));
        });
      }
      if (totalMass == 0) {
        console.error("0 mass...");
        return [8, 8, 8];
      }
      center = vec3_exports.mul(center, 1 / totalMass);
      return center;
    }
    /**
     * Scales poly mesh templates faces towards a center of mass.
     * @template {PolyMeshTemplateFace | PolyMeshTemplateFaceWithUvs} T
     * @param {T[]} faces
     * @param {Vec3} centerOfMass
     * @returns {T[]}
     */
    #scaleFaces(faces, centerOfMass) {
      return faces.map((face) => {
        for (let i = 0; i < 4; i++) {
          let v = face.vertices[i];
          let translated = vec3_exports.add(v.pos, vec3_exports.mul(centerOfMass, -1));
          v.pos = vec3_exports.add(vec3_exports.mul(translated, this.config.SCALE), centerOfMass);
        }
        return face;
      });
    }
    /**
     * Checks if a block matches an `if` condition.
     * @param {Block} block
     * @param {string} conditional
     * @returns {boolean}
     */
    #checkBlockStateConditional(block, conditional) {
      let trimmedConditional = conditional.replaceAll(/\s/g, "");
      let booleanOperations = trimmedConditional.match(/&&|\|\|/g) ?? [];
      let booleanValues = trimmedConditional.split(/&&|\|\|/).map((booleanExpression) => {
        if (booleanExpression == "#copied_via_copy_block") {
          return block["#copied_via_copy_block"] === true;
        } else if (booleanExpression == "!#copied_via_copy_block") {
          return block["#copied_via_copy_block"] !== true;
        }
        let match = booleanExpression.match(/^((?:entity\.)?[\w:&-?]+)(==|>|<|>=|<=|!=)(-?\w+)$/);
        if (!match) {
          console.error(`Incorrectly formatted block state expression "${booleanExpression}" from conditional "${conditional}"
(Match: ${JSON.stringify(match)})`);
          return true;
        }
        let [, blockStateTerm, comparisonOperator, expectedBlockState] = match;
        let blockStateOperation = blockStateTerm.match(/^(entity\.)?([\w:]+)(?:(\?\?|&)(-?\d+))?$/);
        if (!blockStateOperation) {
          console.error(`Incorrectly formed block state term: ${blockStateTerm}`);
          return true;
        }
        let [, usingBlockEntityData, blockStateName, blockStateOperator, blockStateOperandString] =
          blockStateOperation;
        let dataObject = usingBlockEntityData ? block.blockEntityData : block.states;
        let dataObjectName = usingBlockEntityData ? "block entity data" : "states";
        if (!dataObject) {
          console.error(`No ${dataObjectName} in block ${block.name}!`);
          return true;
        }
        if (blockStateOperator != "??" && !(blockStateName in dataObject)) {
          console.error(`Cannot find ${dataObjectName} ${blockStateName} on block ${block.name}`);
          return true;
        }
        let actualBlockState = dataObject[blockStateName];
        if (blockStateOperator) {
          let blockStateOperand = Number(blockStateOperandString);
          if (Number.isNaN(blockStateOperand)) {
            console.error(`${dataObjectName} operand ${blockStateOperand} is not a number!`);
            return true;
          }
          actualBlockState = (function () {
            switch (blockStateOperator) {
              case "&":
                return actualBlockState & blockStateOperand;
              case "??":
                return actualBlockState ?? blockStateOperand;
            }
            console.error(
              `Unknown ${dataObjectName} operator ${blockStateOperator} in term ${blockStateTerm}!`
            );
            return actualBlockState;
          })();
        }
        switch (comparisonOperator) {
          case "==":
            return actualBlockState == expectedBlockState;
          case ">":
            return actualBlockState > expectedBlockState;
          case "<":
            return actualBlockState < expectedBlockState;
          case ">=":
            return actualBlockState >= expectedBlockState;
          case "<=":
            return actualBlockState <= expectedBlockState;
          case "!=":
            return actualBlockState != expectedBlockState;
        }
        console.error(
          `Unknown ${dataObjectName} comparison operator ${comparisonOperator} in expression ${booleanExpression}`
        );
        return true;
      });
      let andRes = new Array(
        booleanOperations.filter((booleanOperation) => booleanOperation == "||").length + 1
      );
      andRes[0] = booleanValues[0];
      let andResI = 1;
      booleanOperations.forEach((booleanOperation, i) => {
        if (booleanOperation == "&&") {
          andRes[andResI - 1] &&= booleanValues[i + 1];
        } else {
          andRes[andResI++] = booleanValues[i + 1];
        }
      });
      let orRes = andRes.some((x) => x);
      return orRes;
    }
    /**
     * Substitutes values from a block into a particular expression.
     * @param {Block} block
     * @param {string} fullExpression
     * @param {Data.Cube} cube
     * @param {string} specialTexture
     * @returns {"#tex" | "carried" | "carried.down" | "carried.east" | "carried.north" | "carried.side" | "carried.south" | "carried.up" | "carried.west" | "down" | "east" | "none" | "north" | "side" | "south" | "up" | "west" | `textures/${string}`} // yes
     */
    #interpolateInBlockValues(block, fullExpression, cube, specialTexture) {
      let wholeStringValue;
      let substitutedExpression = fullExpression.replaceAll(
        /\${([^}]+)}/g,
        /** @type {(...args: string[]) => string} */
        (bracketedExpression, expression) => {
          if (wholeStringValue != void 0) return;
          if (/^Array\.\w+\[[^\[]+\]$/.test(expression)) {
            let [, arrayName, arrayIndexVar] = expression.match(/^Array\.(\w+)\[([^\[]+)\]$/);
            let array = cube.arrays?.[arrayName];
            if (!array) {
              console.error(`Couldn't find array ${arrayName} in cube:`, cube);
              return "";
            }
            let arrayIndex;
            if (arrayIndexVar.startsWith("entity.")) {
              let blockEntityProperty = arrayIndexVar.slice(7);
              if (!(blockEntityProperty in (block.blockEntityData ?? {}))) {
                console.error(
                  `Cannot find block entity property ${blockEntityProperty} in ${block.name}:`,
                  block
                );
                return "";
              }
              arrayIndex = block.blockEntityData[blockEntityProperty];
            } else {
              if (!(arrayIndexVar in (block.states ?? {}))) {
                console.error(`Cannot find block state ${arrayIndexVar} in ${block.name}:`, block);
                return "";
              }
              arrayIndex = block.states[arrayIndexVar];
            }
            if (!(arrayIndex in array)) {
              console.error(`Array index out of bounds: ${JSON.stringify(array)}[${arrayIndex}]`);
              return "";
            }
            return array[arrayIndex];
          }
          let match = expression
            .replaceAll(/\s/g, "")
            .match(
              /^(#block_name|#block_states|#block_entity_data|#tex)((?:\.\w+|\[-?\d+\])*)(\[(-?\d+):(-?\d*)\]|\[:(-?\d+)\])?(?:\?\?(.+))?$/
            );
          if (!match) {
            console.error(`Wrongly formatted expression: ${bracketedExpression}`);
            return "";
          }
          let [, specialVar, propertyChain, ...slicingAndDefault] = match;
          let value = (function () {
            switch (specialVar) {
              case "#block_name":
                return block.name;
              case "#block_states":
                return block.states;
              case "#block_entity_data":
                return block.blockEntityData;
              case "#tex": {
                if (specialTexture == void 0) {
                  console.error(`No #tex for block ${block.name}!`);
                }
                return specialTexture;
              }
            }
            console.error(`Unknown special variable: ${specialVar}`);
          })();
          propertyChain.match(/\.\w+|\[-?\d+\]/g)?.forEach((property) => {
            let keys = property.match(/^\.(\w+)|\[(\d+)\]$/);
            value = value?.[keys[1] ?? keys[2]];
          });
          if (slicingAndDefault[0] != void 0 && typeof value == "string") {
            value = value.slice(
              +slicingAndDefault[1],
              +(
                slicingAndDefault[3] ?? (slicingAndDefault[2] == "" ? void 0 : slicingAndDefault[2])
              )
            );
          }
          if (value == void 0 || value === "") {
            if (slicingAndDefault[4] != void 0) {
              let defaultValue = slicingAndDefault[4];
              if (/SET_WHOLE_STRING\([^)]+\)/.test(defaultValue)) {
                wholeStringValue = defaultValue.match(/\(([^)]+)\)/)[1];
                return;
              } else {
                value = defaultValue;
              }
            } else {
              console.error(`Nothing for ${specialVar}${propertyChain} in block:`, block);
              return "";
            }
          }
          if (typeof value == "number") {
            value = String(value);
          }
          if (typeof value != "string") {
            console.error(`Interpolated value is not a string somehow:`, value);
            return "";
          }
          return value;
        }
      );
      return wholeStringValue ?? substitutedExpression;
    }
    /**
     * Resolves UVs in template faces.
     * @param {PolyMeshTemplateFace[]} faces
     * @param {TextureAtlas} textureAtlas
     * @returns {PolyMeshTemplateFaceWithUvs[]}
     */
    static resolveTemplateFaceUvs(faces, textureAtlas) {
      return faces.map((face) => {
        let imageUv = textureAtlas.uvs[face["textureRefI"]];
        face.vertices.sort((a, b) => a.corner - b.corner);
        if ("crop" in imageUv) {
          this.#applyFaceCropping(face, imageUv.crop);
        }
        let vertices = tuple([
          face.vertices[0],
          face.vertices[1],
          face.vertices[3],
          face.vertices[2],
        ]);
        return {
          normal: face.normal,
          transparency: imageUv.transparency,
          vertices: vertices.map((vertex) => ({
            pos: vertex.pos,
            uv: tuple([
              +(
                (imageUv.uv[0] + imageUv.uvSize[0] * (vertex.corner & 1)) /
                textureAtlas.textureWidth
              ).toFixed(4),
              +(
                1 -
                (imageUv.uv[1] + imageUv.uvSize[1] * (vertex.corner >> 1)) /
                textureAtlas.textureHeight
              ).toFixed(4),
            ]),
          })),
        };
      });
    }
    /**
     * Crops a face, modifying the input object.
     * @param {PolyMeshTemplateFace} face
     * @param {Rectangle} crop
     */
    static #applyFaceCropping(face, crop) {
      let v0 = face.vertices[0];
      let v1 = face.vertices[1];
      let v2 = face.vertices[2];
      let v3 = face.vertices[3];
      let v0pos = v0.pos;
      let v1pos = v1.pos;
      let v2pos = v2.pos;
      let v3pos = v3.pos;
      let textureXDir = vec3_exports.sub(v1pos, v0pos);
      let textureYDir = vec3_exports.sub(v2pos, v0pos);
      let cropXRem = 1 - crop.w - crop.x;
      let cropYRem = 1 - crop.h - crop.y;
      v0.pos = vec3_exports.add(v0pos, [
        textureXDir[0] * crop.x + textureYDir[0] * crop.y,
        textureXDir[1] * crop.x + textureYDir[1] * crop.y,
        textureXDir[2] * crop.x + textureYDir[2] * crop.y,
      ]);
      v1.pos = vec3_exports.add(v1pos, [
        -textureXDir[0] * cropXRem + textureYDir[0] * crop.y,
        -textureXDir[1] * cropXRem + textureYDir[1] * crop.y,
        -textureXDir[2] * cropXRem + textureYDir[2] * crop.y,
      ]);
      v2.pos = vec3_exports.add(v2pos, [
        textureXDir[0] * crop.x - textureYDir[0] * cropYRem,
        textureXDir[1] * crop.x - textureYDir[1] * cropYRem,
        textureXDir[2] * crop.x - textureYDir[2] * cropYRem,
      ]);
      v3.pos = vec3_exports.add(v3pos, [
        -textureXDir[0] * cropXRem - textureYDir[0] * cropYRem,
        -textureXDir[1] * cropXRem - textureYDir[1] * cropYRem,
        -textureXDir[2] * cropXRem - textureYDir[2] * cropYRem,
      ]);
    }
  };

  // PolyMeshMaker.js
  var stringifyVec3 =
    "InternalError" in globalThis
      ? (vec) => vec[0] + "," + vec[1] + "," + vec[2]
      : (vec) => `${vec[0]},${vec[1]},${vec[2]}`;
  var PolyMeshMaker = class {
    /** @readonly @type {PolyMeshTemplateFaceWithUvs[][]} */
    templatePalette;
    /** @readonly @type {[Vec3, number][][]} */
    #blocks;
    /** @readonly @type {JSONMap<Vec3, number>} */
    #positionsWithMultipleBlocks = new JSONMap([], stringifyVec3);
    /** @param {PolyMeshTemplateFaceWithUvs[][]} templatePalette */
    constructor(templatePalette) {
      this.templatePalette = templatePalette;
      this.#blocks = new Array(templatePalette.length);
      for (let i in templatePalette) {
        this.#blocks[i] = [];
      }
    }
    /**
     * Adds an entry from the template palette to the poly mesh, with an optional position offset.
     * @param {number} paletteI
     * @param {Vec3} [positionOffset]
     * @param {number} [layer] 0 = primary layer, 1 = secondary layer
     */
    add(paletteI, positionOffset = [0, 0, 0], layer = 0) {
      this.#blocks[paletteI].push([positionOffset, layer]);
      if (layer > 0) {
        this.#positionsWithMultipleBlocks.set(
          positionOffset,
          this.#positionsWithMultipleBlocks.size
        );
      }
    }
    /** @returns {PolyMesh} */
    export() {
      let positions = new TripleSet();
      let normals = new TripleSet();
      let uvs = new CoupleSet();
      let usedPaletteEntries = Object.entries(this.#blocks).filter(([, val]) => val.length);
      usedPaletteEntries.sort(([, a], [, b]) => b.length - a.length);
      let totalFaceCount = usedPaletteEntries.reduce(
        (sum2, [paletteI]) => sum2 + this.templatePalette[+paletteI].length,
        0
      );
      let polysAndTransparencies = new Array(totalFaceCount);
      let polysAndTransparenciesI = 0;
      let facesToBeReordered = [];
      usedPaletteEntries.forEach(([paletteI, blockPositions]) => {
        let faces = this.templatePalette[+paletteI];
        for (let faceI = 0; faceI < faces.length; faceI++) {
          let face = faces[faceI];
          let normalIndex = normals.add(face.normal);
          let uvIndices = face.vertices.map((vertex) => uvs.add(vertex.uv));
          let polys2 = new Array(blockPositions.length);
          blockPositions.forEach(([blockPos, layer], blockI) => {
            let facePolys = new Array(4);
            for (let vertexI = 0; vertexI < 4; vertexI++) {
              let pos = vec3_exports.toFixed(
                vec3_exports.add(blockPos, face.vertices[vertexI].pos),
                4
              );
              let positionIndex = positions.add(pos);
              facePolys[vertexI] = [positionIndex, normalIndex, uvIndices[vertexI]];
            }
            polys2[blockI] = facePolys;
            if (this.#positionsWithMultipleBlocks.has(blockPos)) {
              let pairI = this.#positionsWithMultipleBlocks.get(blockPos);
              facesToBeReordered[pairI] ??= [];
              facesToBeReordered[pairI][layer] ??= [];
              facesToBeReordered[pairI][layer].push(facePolys);
            }
          });
          polysAndTransparencies[polysAndTransparenciesI++] = {
            transparency: face.transparency,
            polys: polys2,
          };
        }
      });
      polysAndTransparencies.sort((a, b) => a.transparency - b.transparency);
      let polys = [].concat(...polysAndTransparencies.map((a) => a.polys));
      facesToBeReordered.forEach(([primaryLayerFaces, secondaryLayerFaces]) => {
        let earliestSecondaryLayerFaceI = min(
          ...secondaryLayerFaces.map((face) => polys.indexOf(face))
        );
        primaryLayerFaces?.forEach((face) => {
          let primaryLayerFaceI = polys.indexOf(face);
          if (primaryLayerFaceI > earliestSecondaryLayerFaceI) {
            polys.splice(primaryLayerFaceI, 1);
            polys.splice(earliestSecondaryLayerFaceI, 0, face);
            earliestSecondaryLayerFaceI++;
          }
        });
      });
      return {
        normalized_uvs: true,
        // UV coords are really messed up if this is false, I haven't found a way to get it working.
        positions: positions.values,
        normals: normals.values,
        uvs: uvs.values,
        polys,
      };
    }
    clear() {
      for (let i in this.#blocks) {
        this.#blocks[i] = [];
      }
      this.#positionsWithMultipleBlocks.clear();
    }
  };

  // TextureAtlas.js
  var ImageData =
    globalThis.ImageData ??
    class {
      constructor(data, width, height) {
        Object.assign(this, { data, width, height });
      }
    };
  var TextureAtlas = class {
    /** @readonly @type {Data.TextureAtlasMappings["blocksDotJsonPatches"]} */
    #blocksDotJsonPatches;
    /** @readonly @type {Data.TextureAtlasMappings["blocksToUseCarriedTextures"]} */
    #blocksToUseCarriedTextures;
    /** @readonly @type {Data.TextureAtlasMappings["transparentBlocks"]} */
    #transparentBlocks;
    /** @readonly @type {Data.TextureAtlasMappings["terrainTextureTints"]} */
    #terrainTextureTints;
    /** @readonly @type {object} */
    blocksDotJson;
    /** @readonly @type {object} */
    terrainTexture;
    /** @readonly @type {Map<string, number>} */
    #flipbookTexturesAndSizes = new Map();
    /** @readonly @type {RendererConfig} */
    config;
    /** @readonly @type {ResourcePackStack} */
    resourcePackStack;
    /**
     * When makeAtlas() is called, this will contain UV coordinates and sizes for texture references passed as input, as well as cropping information.
     * @type {ImageUv[]}
     */
    uvs;
    /**
     * Contains the actual texture atlas images: [textureName, imageBlob]
     * @type {[string, Blob][]}
     */
    imageBlobs;
    /** @type {number} */
    textureWidth;
    /** @type {number} */
    textureHeight;
    /** @type {number} */
    textureFillEfficiency;
    // how much of the texture atlas is filled with images
    /**
     * The full opacity texture atlas before outlines are added, and before the outline upscale. Structure diagrams use this because they shouldn't have texture outlines.
     * @type {OffscreenCanvas}
     */
    atlasWithoutOutlinesCanvas;
    /**
     * Creates a texture atlas for loading images from texture references and stitching them together.
     * @param {RendererConfig} config
     * @param {ResourcePackStack} resourcePackStack
     * @param {object} blocksDotJson
     * @param {object} terrainTexture
     * @param {object[]} flipbookTextures
     * @param {Data.TextureAtlasMappings} textureAtlasMappings
     */
    constructor(
      config,
      resourcePackStack,
      blocksDotJson,
      terrainTexture,
      flipbookTextures,
      textureAtlasMappings
    ) {
      this.config = config;
      this.resourcePackStack = resourcePackStack;
      this.blocksDotJson = blocksDotJson;
      this.terrainTexture = terrainTexture;
      this.#blocksDotJsonPatches = textureAtlasMappings.blocksDotJsonPatches;
      this.#blocksToUseCarriedTextures = textureAtlasMappings.blocksToUseCarriedTextures;
      this.#transparentBlocks = textureAtlasMappings.transparentBlocks;
      this.#terrainTextureTints = textureAtlasMappings.terrainTextureTints;
      textureAtlasMappings.missingFlipbookTextures.forEach((terrainTextureKey) => {
        this.#flipbookTexturesAndSizes.set(terrainTextureKey, 1);
      });
      flipbookTextures.map((entry) => {
        this.#flipbookTexturesAndSizes.set(entry["flipbook_texture"], entry["replicate"] ?? 1);
      });
    }
    /**
     * Makes a texture atlas from texture references and changes the textureUvs property to reflect UV coordinates and sizes for each reference.
     * @param {TextureReference[]} textureRefs
     */
    async makeAtlas(textureRefs) {
      let textureImageIndices = new Array(textureRefs.length);
      let allTextureFragments = new JSONSet();
      textureRefs.forEach((textureRef, textureRefI) => {
        let texturePath;
        let tint = textureRef.tint;
        let tintLikePng = false;
        let opacity = 1;
        if ("texturePathOverride" in textureRef) {
          texturePath = textureRef.texturePathOverride;
        } else {
          let terrainTextureKey = this.#getTerrainTextureKeyFromTextureReference(textureRef);
          let blockName = textureRef.blockName;
          let variant = textureRef.variant;
          let texturePathAndTint = this.#getTexturePathAndTint(terrainTextureKey, variant);
          texturePath = texturePathAndTint.texturePath;
          if (tint == void 0 && "tint" in texturePathAndTint) {
            tint = hexColorToClampedTriplet(texturePathAndTint.tint);
          }
          if (!texturePath) {
            console.error(`No texture for block ${blockName} on side ${textureRef.textureFace}!`);
            texturePath = this.#getTexturePathAndTint("missing", -1).texturePath;
          }
          if (terrainTextureKey in this.#terrainTextureTints.terrainTextureKeys) {
            let tintColor = this.#terrainTextureTints.terrainTextureKeys[terrainTextureKey];
            if (typeof tintColor == "object") {
              tintLikePng = tintColor.tintLikePng;
              tintColor = tintColor.tint;
            }
            if (tintColor.startsWith("#")) {
              tint = hexColorToClampedTriplet(tintColor);
            } else if (tintColor in this.#terrainTextureTints.colors) {
              tint = hexColorToClampedTriplet(this.#terrainTextureTints.colors[tintColor]);
            } else {
              console.error(`No tint color ${tintColor}`);
            }
          }
          if (blockName in this.#transparentBlocks) {
            opacity = this.#transparentBlocks[blockName];
          }
        }
        let textureFragment = {
          texturePath,
          tint,
          tintLikePng,
          opacity,
          uv: textureRef.uv,
          uvSize: textureRef.uvSize,
        };
        allTextureFragments.add(textureFragment);
        textureImageIndices[textureRefI] = allTextureFragments.indexOf(textureFragment);
      });
      const fragments = Array.from(allTextureFragments);
      return textureImageIndices.map((index) => fragments[index]);
    }
    #getTerrainTextureKeyFromTextureReference(textureRef) {
      if ("terrainTextureOverride" in textureRef) {
        return textureRef.terrainTextureOverride;
      }
      let blockName = textureRef.blockName;
      if (!(blockName in this.blocksDotJson) && blockName in this.#blocksDotJsonPatches) {
        blockName = this.#blocksDotJsonPatches[blockName];
        if (blockName?.includes(".")) {
          textureRef.variant = +blockName.split(".")[1];
          blockName = blockName.split(".")[0];
        }
      }
      let blockEntry = this.blocksDotJson[blockName];
      let terrainTextureKeys;
      if (!blockEntry) {
        console.error(`No blocks.json entry for ${blockName}`);
        return "missing";
      }
      let textureFace = textureRef.textureFace;
      if (textureFace.startsWith("carried")) {
        if ("carried_textures" in blockEntry) {
          if (textureFace == "carried") {
            if (typeof blockEntry["carried_textures"] == "string") {
              return blockEntry["carried_textures"];
            } else {
              console.error(`Specified carried texture for ${blockName} has multiple faces!`);
            }
          } else {
            let carriedFace = textureFace.slice(8);
            let terrainTextureKey = blockEntry["carried_textures"][carriedFace];
            if (["west", "east", "north", "south"].includes(carriedFace)) {
              terrainTextureKey ??= blockEntry["carried_textures"]["side"];
            }
            if (carriedFace == void 0) {
              console.error(`Could not find carried texture face ${carriedFace}!`);
            } else {
              return terrainTextureKey;
            }
          }
        } else {
          console.error(`No carried texture for ${blockName}!`, textureRef, blockEntry);
        }
      }
      if (this.#blocksToUseCarriedTextures.includes(blockName)) {
        terrainTextureKeys = blockEntry["carried_textures"];
        if (!terrainTextureKeys) {
          console.error(
            `Specified carried texture in blocks.json for ${blockName} could not be found`
          );
        }
      }
      terrainTextureKeys ??= blockEntry["textures"];
      if (!terrainTextureKeys) {
        if ("carried_textures" in blockEntry) {
          terrainTextureKeys = blockEntry["carried_textures"];
          console.error(
            `No texture entry found in blocks.json for block ${blockName}! Defaulting to carried texture.`
          );
        } else {
          terrainTextureKeys = "missing";
          console.error(`No texture entry found in blocks.json for block ${blockName}!`);
        }
      }
      if (typeof terrainTextureKeys == "string") {
        return terrainTextureKeys;
      } else {
        return (
          terrainTextureKeys[textureFace] ??
          terrainTextureKeys[
          ["west", "east", "north", "south"].includes(textureFace)
            ? "side"
            : (function () {
              let defaultFace = Object.keys(terrainTextureKeys)[0];
              console.error(
                `Unknown texture face ${textureFace}! Defaulting to ${defaultFace}.`
              );
              return defaultFace;
            })()
          ]
        );
      }
    }
    /**
     * Gets the texture path from a terrain texture key and variant index.
     * @param {string} terrainTextureKey
     * @param {number} variant
     * @returns {{ texturePath: string, tint?: string }}
     */
    #getTexturePathAndTint(terrainTextureKey, variant) {
      let texturePath = this.terrainTexture["texture_data"][terrainTextureKey]?.["textures"];
      if (!texturePath) {
        console.warn(`No terrain_texture.json entry for key ${terrainTextureKey}`);
        return;
      }
      if (Array.isArray(texturePath)) {
        if (texturePath.length == 1) {
          texturePath = texturePath[0];
        } else {
          if (variant == -1) {
            console.warn(
              `Unknown variant to choose for terrain texture key ${terrainTextureKey}; defaulting to the first`
            );
            variant = 0;
          }
          if (!(variant in texturePath)) {
            console.error(
              `Variant ${variant} does not exist for terrain texture key ${terrainTextureKey}! Defaulting to 0.`
            );
            variant = 0;
          }
          texturePath = texturePath[variant];
        }
      }
      if (typeof texturePath == "string") {
        return { texturePath };
      } else {
        return {
          texturePath: texturePath["path"],
          tint: texturePath["overlay_color"] ?? texturePath["tint_color"],
          // grass uses overlay_color, lilypads use tint_color :/
        };
      }
    }
    /**
     * Loads images from a set of tinted texture paths.
     * @param {JSONSet<TextureFragment>} textureFragments
     * @returns {Promise<ImageFragment[]>}
     */
    bounds(imageData, startX = 0, startY = 0, imageW = imageData.width, imageH = imageData.height) {
      let minX = imageData.width,
        minY = imageData.height,
        maxX = 0,
        maxY = 0;
      for (let y = startY; y < startY + imageH; y++) {
        for (let x = startX; x < startX + imageW; x++) {
          let i = (y * imageData.width + x) * 4;
          if (imageData.data[i + 3] > 0) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      return { minX, minY, maxX, maxY };
    }
    tintImageData(imageData, tint, onlyAlpha = false) {
      let newImageData = new ImageData(
        new Uint8ClampedArray(imageData.data),
        imageData.width,
        imageData.height
      );
      let data = newImageData.data;
      for (let i = 0; i < data.length; i += 4) {
        if (!onlyAlpha || data[i + 3] == 255) {
          data[i] *= tint[0];
          data[i + 1] *= tint[1];
          data[i + 2] *= tint[2];
        }
        if (onlyAlpha) {
          data[i + 3] = 255;
        }
      }
      return newImageData;
    }
  };

  // entry.js
  HC.renderer = { BlockGeoMaker, PolyMeshMaker, TextureAtlas, getGeoSpaceBlockPos, data: {} };
})();
