#!/usr/bin/env node
import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/tweetnacl/nacl-fast.js
var require_nacl_fast = __commonJS({
  "node_modules/tweetnacl/nacl-fast.js"(exports, module) {
    (function(nacl2) {
      "use strict";
      var gf = function(init) {
        var i, r = new Float64Array(16);
        if (init) for (i = 0; i < init.length; i++) r[i] = init[i];
        return r;
      };
      var randombytes = function() {
        throw new Error("no PRNG");
      };
      var _0 = new Uint8Array(16);
      var _9 = new Uint8Array(32);
      _9[0] = 9;
      var gf0 = gf(), gf1 = gf([1]), _121665 = gf([56129, 1]), D = gf([30883, 4953, 19914, 30187, 55467, 16705, 2637, 112, 59544, 30585, 16505, 36039, 65139, 11119, 27886, 20995]), D2 = gf([61785, 9906, 39828, 60374, 45398, 33411, 5274, 224, 53552, 61171, 33010, 6542, 64743, 22239, 55772, 9222]), X = gf([54554, 36645, 11616, 51542, 42930, 38181, 51040, 26924, 56412, 64982, 57905, 49316, 21502, 52590, 14035, 8553]), Y = gf([26200, 26214, 26214, 26214, 26214, 26214, 26214, 26214, 26214, 26214, 26214, 26214, 26214, 26214, 26214, 26214]), I = gf([41136, 18958, 6951, 50414, 58488, 44335, 6150, 12099, 55207, 15867, 153, 11085, 57099, 20417, 9344, 11139]);
      function ts64(x, i, h, l) {
        x[i] = h >> 24 & 255;
        x[i + 1] = h >> 16 & 255;
        x[i + 2] = h >> 8 & 255;
        x[i + 3] = h & 255;
        x[i + 4] = l >> 24 & 255;
        x[i + 5] = l >> 16 & 255;
        x[i + 6] = l >> 8 & 255;
        x[i + 7] = l & 255;
      }
      function vn(x, xi, y, yi, n) {
        var i, d = 0;
        for (i = 0; i < n; i++) d |= x[xi + i] ^ y[yi + i];
        return (1 & d - 1 >>> 8) - 1;
      }
      function crypto_verify_16(x, xi, y, yi) {
        return vn(x, xi, y, yi, 16);
      }
      function crypto_verify_32(x, xi, y, yi) {
        return vn(x, xi, y, yi, 32);
      }
      function core_salsa20(o, p, k, c) {
        var j0 = c[0] & 255 | (c[1] & 255) << 8 | (c[2] & 255) << 16 | (c[3] & 255) << 24, j1 = k[0] & 255 | (k[1] & 255) << 8 | (k[2] & 255) << 16 | (k[3] & 255) << 24, j2 = k[4] & 255 | (k[5] & 255) << 8 | (k[6] & 255) << 16 | (k[7] & 255) << 24, j3 = k[8] & 255 | (k[9] & 255) << 8 | (k[10] & 255) << 16 | (k[11] & 255) << 24, j4 = k[12] & 255 | (k[13] & 255) << 8 | (k[14] & 255) << 16 | (k[15] & 255) << 24, j5 = c[4] & 255 | (c[5] & 255) << 8 | (c[6] & 255) << 16 | (c[7] & 255) << 24, j6 = p[0] & 255 | (p[1] & 255) << 8 | (p[2] & 255) << 16 | (p[3] & 255) << 24, j7 = p[4] & 255 | (p[5] & 255) << 8 | (p[6] & 255) << 16 | (p[7] & 255) << 24, j8 = p[8] & 255 | (p[9] & 255) << 8 | (p[10] & 255) << 16 | (p[11] & 255) << 24, j9 = p[12] & 255 | (p[13] & 255) << 8 | (p[14] & 255) << 16 | (p[15] & 255) << 24, j10 = c[8] & 255 | (c[9] & 255) << 8 | (c[10] & 255) << 16 | (c[11] & 255) << 24, j11 = k[16] & 255 | (k[17] & 255) << 8 | (k[18] & 255) << 16 | (k[19] & 255) << 24, j12 = k[20] & 255 | (k[21] & 255) << 8 | (k[22] & 255) << 16 | (k[23] & 255) << 24, j13 = k[24] & 255 | (k[25] & 255) << 8 | (k[26] & 255) << 16 | (k[27] & 255) << 24, j14 = k[28] & 255 | (k[29] & 255) << 8 | (k[30] & 255) << 16 | (k[31] & 255) << 24, j15 = c[12] & 255 | (c[13] & 255) << 8 | (c[14] & 255) << 16 | (c[15] & 255) << 24;
        var x0 = j0, x1 = j1, x2 = j2, x3 = j3, x4 = j4, x5 = j5, x6 = j6, x7 = j7, x8 = j8, x9 = j9, x10 = j10, x11 = j11, x12 = j12, x13 = j13, x14 = j14, x15 = j15, u;
        for (var i = 0; i < 20; i += 2) {
          u = x0 + x12 | 0;
          x4 ^= u << 7 | u >>> 32 - 7;
          u = x4 + x0 | 0;
          x8 ^= u << 9 | u >>> 32 - 9;
          u = x8 + x4 | 0;
          x12 ^= u << 13 | u >>> 32 - 13;
          u = x12 + x8 | 0;
          x0 ^= u << 18 | u >>> 32 - 18;
          u = x5 + x1 | 0;
          x9 ^= u << 7 | u >>> 32 - 7;
          u = x9 + x5 | 0;
          x13 ^= u << 9 | u >>> 32 - 9;
          u = x13 + x9 | 0;
          x1 ^= u << 13 | u >>> 32 - 13;
          u = x1 + x13 | 0;
          x5 ^= u << 18 | u >>> 32 - 18;
          u = x10 + x6 | 0;
          x14 ^= u << 7 | u >>> 32 - 7;
          u = x14 + x10 | 0;
          x2 ^= u << 9 | u >>> 32 - 9;
          u = x2 + x14 | 0;
          x6 ^= u << 13 | u >>> 32 - 13;
          u = x6 + x2 | 0;
          x10 ^= u << 18 | u >>> 32 - 18;
          u = x15 + x11 | 0;
          x3 ^= u << 7 | u >>> 32 - 7;
          u = x3 + x15 | 0;
          x7 ^= u << 9 | u >>> 32 - 9;
          u = x7 + x3 | 0;
          x11 ^= u << 13 | u >>> 32 - 13;
          u = x11 + x7 | 0;
          x15 ^= u << 18 | u >>> 32 - 18;
          u = x0 + x3 | 0;
          x1 ^= u << 7 | u >>> 32 - 7;
          u = x1 + x0 | 0;
          x2 ^= u << 9 | u >>> 32 - 9;
          u = x2 + x1 | 0;
          x3 ^= u << 13 | u >>> 32 - 13;
          u = x3 + x2 | 0;
          x0 ^= u << 18 | u >>> 32 - 18;
          u = x5 + x4 | 0;
          x6 ^= u << 7 | u >>> 32 - 7;
          u = x6 + x5 | 0;
          x7 ^= u << 9 | u >>> 32 - 9;
          u = x7 + x6 | 0;
          x4 ^= u << 13 | u >>> 32 - 13;
          u = x4 + x7 | 0;
          x5 ^= u << 18 | u >>> 32 - 18;
          u = x10 + x9 | 0;
          x11 ^= u << 7 | u >>> 32 - 7;
          u = x11 + x10 | 0;
          x8 ^= u << 9 | u >>> 32 - 9;
          u = x8 + x11 | 0;
          x9 ^= u << 13 | u >>> 32 - 13;
          u = x9 + x8 | 0;
          x10 ^= u << 18 | u >>> 32 - 18;
          u = x15 + x14 | 0;
          x12 ^= u << 7 | u >>> 32 - 7;
          u = x12 + x15 | 0;
          x13 ^= u << 9 | u >>> 32 - 9;
          u = x13 + x12 | 0;
          x14 ^= u << 13 | u >>> 32 - 13;
          u = x14 + x13 | 0;
          x15 ^= u << 18 | u >>> 32 - 18;
        }
        x0 = x0 + j0 | 0;
        x1 = x1 + j1 | 0;
        x2 = x2 + j2 | 0;
        x3 = x3 + j3 | 0;
        x4 = x4 + j4 | 0;
        x5 = x5 + j5 | 0;
        x6 = x6 + j6 | 0;
        x7 = x7 + j7 | 0;
        x8 = x8 + j8 | 0;
        x9 = x9 + j9 | 0;
        x10 = x10 + j10 | 0;
        x11 = x11 + j11 | 0;
        x12 = x12 + j12 | 0;
        x13 = x13 + j13 | 0;
        x14 = x14 + j14 | 0;
        x15 = x15 + j15 | 0;
        o[0] = x0 >>> 0 & 255;
        o[1] = x0 >>> 8 & 255;
        o[2] = x0 >>> 16 & 255;
        o[3] = x0 >>> 24 & 255;
        o[4] = x1 >>> 0 & 255;
        o[5] = x1 >>> 8 & 255;
        o[6] = x1 >>> 16 & 255;
        o[7] = x1 >>> 24 & 255;
        o[8] = x2 >>> 0 & 255;
        o[9] = x2 >>> 8 & 255;
        o[10] = x2 >>> 16 & 255;
        o[11] = x2 >>> 24 & 255;
        o[12] = x3 >>> 0 & 255;
        o[13] = x3 >>> 8 & 255;
        o[14] = x3 >>> 16 & 255;
        o[15] = x3 >>> 24 & 255;
        o[16] = x4 >>> 0 & 255;
        o[17] = x4 >>> 8 & 255;
        o[18] = x4 >>> 16 & 255;
        o[19] = x4 >>> 24 & 255;
        o[20] = x5 >>> 0 & 255;
        o[21] = x5 >>> 8 & 255;
        o[22] = x5 >>> 16 & 255;
        o[23] = x5 >>> 24 & 255;
        o[24] = x6 >>> 0 & 255;
        o[25] = x6 >>> 8 & 255;
        o[26] = x6 >>> 16 & 255;
        o[27] = x6 >>> 24 & 255;
        o[28] = x7 >>> 0 & 255;
        o[29] = x7 >>> 8 & 255;
        o[30] = x7 >>> 16 & 255;
        o[31] = x7 >>> 24 & 255;
        o[32] = x8 >>> 0 & 255;
        o[33] = x8 >>> 8 & 255;
        o[34] = x8 >>> 16 & 255;
        o[35] = x8 >>> 24 & 255;
        o[36] = x9 >>> 0 & 255;
        o[37] = x9 >>> 8 & 255;
        o[38] = x9 >>> 16 & 255;
        o[39] = x9 >>> 24 & 255;
        o[40] = x10 >>> 0 & 255;
        o[41] = x10 >>> 8 & 255;
        o[42] = x10 >>> 16 & 255;
        o[43] = x10 >>> 24 & 255;
        o[44] = x11 >>> 0 & 255;
        o[45] = x11 >>> 8 & 255;
        o[46] = x11 >>> 16 & 255;
        o[47] = x11 >>> 24 & 255;
        o[48] = x12 >>> 0 & 255;
        o[49] = x12 >>> 8 & 255;
        o[50] = x12 >>> 16 & 255;
        o[51] = x12 >>> 24 & 255;
        o[52] = x13 >>> 0 & 255;
        o[53] = x13 >>> 8 & 255;
        o[54] = x13 >>> 16 & 255;
        o[55] = x13 >>> 24 & 255;
        o[56] = x14 >>> 0 & 255;
        o[57] = x14 >>> 8 & 255;
        o[58] = x14 >>> 16 & 255;
        o[59] = x14 >>> 24 & 255;
        o[60] = x15 >>> 0 & 255;
        o[61] = x15 >>> 8 & 255;
        o[62] = x15 >>> 16 & 255;
        o[63] = x15 >>> 24 & 255;
      }
      function core_hsalsa20(o, p, k, c) {
        var j0 = c[0] & 255 | (c[1] & 255) << 8 | (c[2] & 255) << 16 | (c[3] & 255) << 24, j1 = k[0] & 255 | (k[1] & 255) << 8 | (k[2] & 255) << 16 | (k[3] & 255) << 24, j2 = k[4] & 255 | (k[5] & 255) << 8 | (k[6] & 255) << 16 | (k[7] & 255) << 24, j3 = k[8] & 255 | (k[9] & 255) << 8 | (k[10] & 255) << 16 | (k[11] & 255) << 24, j4 = k[12] & 255 | (k[13] & 255) << 8 | (k[14] & 255) << 16 | (k[15] & 255) << 24, j5 = c[4] & 255 | (c[5] & 255) << 8 | (c[6] & 255) << 16 | (c[7] & 255) << 24, j6 = p[0] & 255 | (p[1] & 255) << 8 | (p[2] & 255) << 16 | (p[3] & 255) << 24, j7 = p[4] & 255 | (p[5] & 255) << 8 | (p[6] & 255) << 16 | (p[7] & 255) << 24, j8 = p[8] & 255 | (p[9] & 255) << 8 | (p[10] & 255) << 16 | (p[11] & 255) << 24, j9 = p[12] & 255 | (p[13] & 255) << 8 | (p[14] & 255) << 16 | (p[15] & 255) << 24, j10 = c[8] & 255 | (c[9] & 255) << 8 | (c[10] & 255) << 16 | (c[11] & 255) << 24, j11 = k[16] & 255 | (k[17] & 255) << 8 | (k[18] & 255) << 16 | (k[19] & 255) << 24, j12 = k[20] & 255 | (k[21] & 255) << 8 | (k[22] & 255) << 16 | (k[23] & 255) << 24, j13 = k[24] & 255 | (k[25] & 255) << 8 | (k[26] & 255) << 16 | (k[27] & 255) << 24, j14 = k[28] & 255 | (k[29] & 255) << 8 | (k[30] & 255) << 16 | (k[31] & 255) << 24, j15 = c[12] & 255 | (c[13] & 255) << 8 | (c[14] & 255) << 16 | (c[15] & 255) << 24;
        var x0 = j0, x1 = j1, x2 = j2, x3 = j3, x4 = j4, x5 = j5, x6 = j6, x7 = j7, x8 = j8, x9 = j9, x10 = j10, x11 = j11, x12 = j12, x13 = j13, x14 = j14, x15 = j15, u;
        for (var i = 0; i < 20; i += 2) {
          u = x0 + x12 | 0;
          x4 ^= u << 7 | u >>> 32 - 7;
          u = x4 + x0 | 0;
          x8 ^= u << 9 | u >>> 32 - 9;
          u = x8 + x4 | 0;
          x12 ^= u << 13 | u >>> 32 - 13;
          u = x12 + x8 | 0;
          x0 ^= u << 18 | u >>> 32 - 18;
          u = x5 + x1 | 0;
          x9 ^= u << 7 | u >>> 32 - 7;
          u = x9 + x5 | 0;
          x13 ^= u << 9 | u >>> 32 - 9;
          u = x13 + x9 | 0;
          x1 ^= u << 13 | u >>> 32 - 13;
          u = x1 + x13 | 0;
          x5 ^= u << 18 | u >>> 32 - 18;
          u = x10 + x6 | 0;
          x14 ^= u << 7 | u >>> 32 - 7;
          u = x14 + x10 | 0;
          x2 ^= u << 9 | u >>> 32 - 9;
          u = x2 + x14 | 0;
          x6 ^= u << 13 | u >>> 32 - 13;
          u = x6 + x2 | 0;
          x10 ^= u << 18 | u >>> 32 - 18;
          u = x15 + x11 | 0;
          x3 ^= u << 7 | u >>> 32 - 7;
          u = x3 + x15 | 0;
          x7 ^= u << 9 | u >>> 32 - 9;
          u = x7 + x3 | 0;
          x11 ^= u << 13 | u >>> 32 - 13;
          u = x11 + x7 | 0;
          x15 ^= u << 18 | u >>> 32 - 18;
          u = x0 + x3 | 0;
          x1 ^= u << 7 | u >>> 32 - 7;
          u = x1 + x0 | 0;
          x2 ^= u << 9 | u >>> 32 - 9;
          u = x2 + x1 | 0;
          x3 ^= u << 13 | u >>> 32 - 13;
          u = x3 + x2 | 0;
          x0 ^= u << 18 | u >>> 32 - 18;
          u = x5 + x4 | 0;
          x6 ^= u << 7 | u >>> 32 - 7;
          u = x6 + x5 | 0;
          x7 ^= u << 9 | u >>> 32 - 9;
          u = x7 + x6 | 0;
          x4 ^= u << 13 | u >>> 32 - 13;
          u = x4 + x7 | 0;
          x5 ^= u << 18 | u >>> 32 - 18;
          u = x10 + x9 | 0;
          x11 ^= u << 7 | u >>> 32 - 7;
          u = x11 + x10 | 0;
          x8 ^= u << 9 | u >>> 32 - 9;
          u = x8 + x11 | 0;
          x9 ^= u << 13 | u >>> 32 - 13;
          u = x9 + x8 | 0;
          x10 ^= u << 18 | u >>> 32 - 18;
          u = x15 + x14 | 0;
          x12 ^= u << 7 | u >>> 32 - 7;
          u = x12 + x15 | 0;
          x13 ^= u << 9 | u >>> 32 - 9;
          u = x13 + x12 | 0;
          x14 ^= u << 13 | u >>> 32 - 13;
          u = x14 + x13 | 0;
          x15 ^= u << 18 | u >>> 32 - 18;
        }
        o[0] = x0 >>> 0 & 255;
        o[1] = x0 >>> 8 & 255;
        o[2] = x0 >>> 16 & 255;
        o[3] = x0 >>> 24 & 255;
        o[4] = x5 >>> 0 & 255;
        o[5] = x5 >>> 8 & 255;
        o[6] = x5 >>> 16 & 255;
        o[7] = x5 >>> 24 & 255;
        o[8] = x10 >>> 0 & 255;
        o[9] = x10 >>> 8 & 255;
        o[10] = x10 >>> 16 & 255;
        o[11] = x10 >>> 24 & 255;
        o[12] = x15 >>> 0 & 255;
        o[13] = x15 >>> 8 & 255;
        o[14] = x15 >>> 16 & 255;
        o[15] = x15 >>> 24 & 255;
        o[16] = x6 >>> 0 & 255;
        o[17] = x6 >>> 8 & 255;
        o[18] = x6 >>> 16 & 255;
        o[19] = x6 >>> 24 & 255;
        o[20] = x7 >>> 0 & 255;
        o[21] = x7 >>> 8 & 255;
        o[22] = x7 >>> 16 & 255;
        o[23] = x7 >>> 24 & 255;
        o[24] = x8 >>> 0 & 255;
        o[25] = x8 >>> 8 & 255;
        o[26] = x8 >>> 16 & 255;
        o[27] = x8 >>> 24 & 255;
        o[28] = x9 >>> 0 & 255;
        o[29] = x9 >>> 8 & 255;
        o[30] = x9 >>> 16 & 255;
        o[31] = x9 >>> 24 & 255;
      }
      function crypto_core_salsa20(out, inp, k, c) {
        core_salsa20(out, inp, k, c);
      }
      function crypto_core_hsalsa20(out, inp, k, c) {
        core_hsalsa20(out, inp, k, c);
      }
      var sigma = new Uint8Array([101, 120, 112, 97, 110, 100, 32, 51, 50, 45, 98, 121, 116, 101, 32, 107]);
      function crypto_stream_salsa20_xor(c, cpos, m, mpos, b, n, k) {
        var z = new Uint8Array(16), x = new Uint8Array(64);
        var u, i;
        for (i = 0; i < 16; i++) z[i] = 0;
        for (i = 0; i < 8; i++) z[i] = n[i];
        while (b >= 64) {
          crypto_core_salsa20(x, z, k, sigma);
          for (i = 0; i < 64; i++) c[cpos + i] = m[mpos + i] ^ x[i];
          u = 1;
          for (i = 8; i < 16; i++) {
            u = u + (z[i] & 255) | 0;
            z[i] = u & 255;
            u >>>= 8;
          }
          b -= 64;
          cpos += 64;
          mpos += 64;
        }
        if (b > 0) {
          crypto_core_salsa20(x, z, k, sigma);
          for (i = 0; i < b; i++) c[cpos + i] = m[mpos + i] ^ x[i];
        }
        return 0;
      }
      function crypto_stream_salsa20(c, cpos, b, n, k) {
        var z = new Uint8Array(16), x = new Uint8Array(64);
        var u, i;
        for (i = 0; i < 16; i++) z[i] = 0;
        for (i = 0; i < 8; i++) z[i] = n[i];
        while (b >= 64) {
          crypto_core_salsa20(x, z, k, sigma);
          for (i = 0; i < 64; i++) c[cpos + i] = x[i];
          u = 1;
          for (i = 8; i < 16; i++) {
            u = u + (z[i] & 255) | 0;
            z[i] = u & 255;
            u >>>= 8;
          }
          b -= 64;
          cpos += 64;
        }
        if (b > 0) {
          crypto_core_salsa20(x, z, k, sigma);
          for (i = 0; i < b; i++) c[cpos + i] = x[i];
        }
        return 0;
      }
      function crypto_stream(c, cpos, d, n, k) {
        var s = new Uint8Array(32);
        crypto_core_hsalsa20(s, n, k, sigma);
        var sn = new Uint8Array(8);
        for (var i = 0; i < 8; i++) sn[i] = n[i + 16];
        return crypto_stream_salsa20(c, cpos, d, sn, s);
      }
      function crypto_stream_xor(c, cpos, m, mpos, d, n, k) {
        var s = new Uint8Array(32);
        crypto_core_hsalsa20(s, n, k, sigma);
        var sn = new Uint8Array(8);
        for (var i = 0; i < 8; i++) sn[i] = n[i + 16];
        return crypto_stream_salsa20_xor(c, cpos, m, mpos, d, sn, s);
      }
      var poly1305 = function(key) {
        this.buffer = new Uint8Array(16);
        this.r = new Uint16Array(10);
        this.h = new Uint16Array(10);
        this.pad = new Uint16Array(8);
        this.leftover = 0;
        this.fin = 0;
        var t0, t1, t2, t3, t4, t5, t6, t7;
        t0 = key[0] & 255 | (key[1] & 255) << 8;
        this.r[0] = t0 & 8191;
        t1 = key[2] & 255 | (key[3] & 255) << 8;
        this.r[1] = (t0 >>> 13 | t1 << 3) & 8191;
        t2 = key[4] & 255 | (key[5] & 255) << 8;
        this.r[2] = (t1 >>> 10 | t2 << 6) & 7939;
        t3 = key[6] & 255 | (key[7] & 255) << 8;
        this.r[3] = (t2 >>> 7 | t3 << 9) & 8191;
        t4 = key[8] & 255 | (key[9] & 255) << 8;
        this.r[4] = (t3 >>> 4 | t4 << 12) & 255;
        this.r[5] = t4 >>> 1 & 8190;
        t5 = key[10] & 255 | (key[11] & 255) << 8;
        this.r[6] = (t4 >>> 14 | t5 << 2) & 8191;
        t6 = key[12] & 255 | (key[13] & 255) << 8;
        this.r[7] = (t5 >>> 11 | t6 << 5) & 8065;
        t7 = key[14] & 255 | (key[15] & 255) << 8;
        this.r[8] = (t6 >>> 8 | t7 << 8) & 8191;
        this.r[9] = t7 >>> 5 & 127;
        this.pad[0] = key[16] & 255 | (key[17] & 255) << 8;
        this.pad[1] = key[18] & 255 | (key[19] & 255) << 8;
        this.pad[2] = key[20] & 255 | (key[21] & 255) << 8;
        this.pad[3] = key[22] & 255 | (key[23] & 255) << 8;
        this.pad[4] = key[24] & 255 | (key[25] & 255) << 8;
        this.pad[5] = key[26] & 255 | (key[27] & 255) << 8;
        this.pad[6] = key[28] & 255 | (key[29] & 255) << 8;
        this.pad[7] = key[30] & 255 | (key[31] & 255) << 8;
      };
      poly1305.prototype.blocks = function(m, mpos, bytes) {
        var hibit = this.fin ? 0 : 1 << 11;
        var t0, t1, t2, t3, t4, t5, t6, t7, c;
        var d0, d1, d2, d3, d4, d5, d6, d7, d8, d9;
        var h0 = this.h[0], h1 = this.h[1], h2 = this.h[2], h3 = this.h[3], h4 = this.h[4], h5 = this.h[5], h6 = this.h[6], h7 = this.h[7], h8 = this.h[8], h9 = this.h[9];
        var r0 = this.r[0], r1 = this.r[1], r2 = this.r[2], r3 = this.r[3], r4 = this.r[4], r5 = this.r[5], r6 = this.r[6], r7 = this.r[7], r8 = this.r[8], r9 = this.r[9];
        while (bytes >= 16) {
          t0 = m[mpos + 0] & 255 | (m[mpos + 1] & 255) << 8;
          h0 += t0 & 8191;
          t1 = m[mpos + 2] & 255 | (m[mpos + 3] & 255) << 8;
          h1 += (t0 >>> 13 | t1 << 3) & 8191;
          t2 = m[mpos + 4] & 255 | (m[mpos + 5] & 255) << 8;
          h2 += (t1 >>> 10 | t2 << 6) & 8191;
          t3 = m[mpos + 6] & 255 | (m[mpos + 7] & 255) << 8;
          h3 += (t2 >>> 7 | t3 << 9) & 8191;
          t4 = m[mpos + 8] & 255 | (m[mpos + 9] & 255) << 8;
          h4 += (t3 >>> 4 | t4 << 12) & 8191;
          h5 += t4 >>> 1 & 8191;
          t5 = m[mpos + 10] & 255 | (m[mpos + 11] & 255) << 8;
          h6 += (t4 >>> 14 | t5 << 2) & 8191;
          t6 = m[mpos + 12] & 255 | (m[mpos + 13] & 255) << 8;
          h7 += (t5 >>> 11 | t6 << 5) & 8191;
          t7 = m[mpos + 14] & 255 | (m[mpos + 15] & 255) << 8;
          h8 += (t6 >>> 8 | t7 << 8) & 8191;
          h9 += t7 >>> 5 | hibit;
          c = 0;
          d0 = c;
          d0 += h0 * r0;
          d0 += h1 * (5 * r9);
          d0 += h2 * (5 * r8);
          d0 += h3 * (5 * r7);
          d0 += h4 * (5 * r6);
          c = d0 >>> 13;
          d0 &= 8191;
          d0 += h5 * (5 * r5);
          d0 += h6 * (5 * r4);
          d0 += h7 * (5 * r3);
          d0 += h8 * (5 * r2);
          d0 += h9 * (5 * r1);
          c += d0 >>> 13;
          d0 &= 8191;
          d1 = c;
          d1 += h0 * r1;
          d1 += h1 * r0;
          d1 += h2 * (5 * r9);
          d1 += h3 * (5 * r8);
          d1 += h4 * (5 * r7);
          c = d1 >>> 13;
          d1 &= 8191;
          d1 += h5 * (5 * r6);
          d1 += h6 * (5 * r5);
          d1 += h7 * (5 * r4);
          d1 += h8 * (5 * r3);
          d1 += h9 * (5 * r2);
          c += d1 >>> 13;
          d1 &= 8191;
          d2 = c;
          d2 += h0 * r2;
          d2 += h1 * r1;
          d2 += h2 * r0;
          d2 += h3 * (5 * r9);
          d2 += h4 * (5 * r8);
          c = d2 >>> 13;
          d2 &= 8191;
          d2 += h5 * (5 * r7);
          d2 += h6 * (5 * r6);
          d2 += h7 * (5 * r5);
          d2 += h8 * (5 * r4);
          d2 += h9 * (5 * r3);
          c += d2 >>> 13;
          d2 &= 8191;
          d3 = c;
          d3 += h0 * r3;
          d3 += h1 * r2;
          d3 += h2 * r1;
          d3 += h3 * r0;
          d3 += h4 * (5 * r9);
          c = d3 >>> 13;
          d3 &= 8191;
          d3 += h5 * (5 * r8);
          d3 += h6 * (5 * r7);
          d3 += h7 * (5 * r6);
          d3 += h8 * (5 * r5);
          d3 += h9 * (5 * r4);
          c += d3 >>> 13;
          d3 &= 8191;
          d4 = c;
          d4 += h0 * r4;
          d4 += h1 * r3;
          d4 += h2 * r2;
          d4 += h3 * r1;
          d4 += h4 * r0;
          c = d4 >>> 13;
          d4 &= 8191;
          d4 += h5 * (5 * r9);
          d4 += h6 * (5 * r8);
          d4 += h7 * (5 * r7);
          d4 += h8 * (5 * r6);
          d4 += h9 * (5 * r5);
          c += d4 >>> 13;
          d4 &= 8191;
          d5 = c;
          d5 += h0 * r5;
          d5 += h1 * r4;
          d5 += h2 * r3;
          d5 += h3 * r2;
          d5 += h4 * r1;
          c = d5 >>> 13;
          d5 &= 8191;
          d5 += h5 * r0;
          d5 += h6 * (5 * r9);
          d5 += h7 * (5 * r8);
          d5 += h8 * (5 * r7);
          d5 += h9 * (5 * r6);
          c += d5 >>> 13;
          d5 &= 8191;
          d6 = c;
          d6 += h0 * r6;
          d6 += h1 * r5;
          d6 += h2 * r4;
          d6 += h3 * r3;
          d6 += h4 * r2;
          c = d6 >>> 13;
          d6 &= 8191;
          d6 += h5 * r1;
          d6 += h6 * r0;
          d6 += h7 * (5 * r9);
          d6 += h8 * (5 * r8);
          d6 += h9 * (5 * r7);
          c += d6 >>> 13;
          d6 &= 8191;
          d7 = c;
          d7 += h0 * r7;
          d7 += h1 * r6;
          d7 += h2 * r5;
          d7 += h3 * r4;
          d7 += h4 * r3;
          c = d7 >>> 13;
          d7 &= 8191;
          d7 += h5 * r2;
          d7 += h6 * r1;
          d7 += h7 * r0;
          d7 += h8 * (5 * r9);
          d7 += h9 * (5 * r8);
          c += d7 >>> 13;
          d7 &= 8191;
          d8 = c;
          d8 += h0 * r8;
          d8 += h1 * r7;
          d8 += h2 * r6;
          d8 += h3 * r5;
          d8 += h4 * r4;
          c = d8 >>> 13;
          d8 &= 8191;
          d8 += h5 * r3;
          d8 += h6 * r2;
          d8 += h7 * r1;
          d8 += h8 * r0;
          d8 += h9 * (5 * r9);
          c += d8 >>> 13;
          d8 &= 8191;
          d9 = c;
          d9 += h0 * r9;
          d9 += h1 * r8;
          d9 += h2 * r7;
          d9 += h3 * r6;
          d9 += h4 * r5;
          c = d9 >>> 13;
          d9 &= 8191;
          d9 += h5 * r4;
          d9 += h6 * r3;
          d9 += h7 * r2;
          d9 += h8 * r1;
          d9 += h9 * r0;
          c += d9 >>> 13;
          d9 &= 8191;
          c = (c << 2) + c | 0;
          c = c + d0 | 0;
          d0 = c & 8191;
          c = c >>> 13;
          d1 += c;
          h0 = d0;
          h1 = d1;
          h2 = d2;
          h3 = d3;
          h4 = d4;
          h5 = d5;
          h6 = d6;
          h7 = d7;
          h8 = d8;
          h9 = d9;
          mpos += 16;
          bytes -= 16;
        }
        this.h[0] = h0;
        this.h[1] = h1;
        this.h[2] = h2;
        this.h[3] = h3;
        this.h[4] = h4;
        this.h[5] = h5;
        this.h[6] = h6;
        this.h[7] = h7;
        this.h[8] = h8;
        this.h[9] = h9;
      };
      poly1305.prototype.finish = function(mac, macpos) {
        var g = new Uint16Array(10);
        var c, mask, f, i;
        if (this.leftover) {
          i = this.leftover;
          this.buffer[i++] = 1;
          for (; i < 16; i++) this.buffer[i] = 0;
          this.fin = 1;
          this.blocks(this.buffer, 0, 16);
        }
        c = this.h[1] >>> 13;
        this.h[1] &= 8191;
        for (i = 2; i < 10; i++) {
          this.h[i] += c;
          c = this.h[i] >>> 13;
          this.h[i] &= 8191;
        }
        this.h[0] += c * 5;
        c = this.h[0] >>> 13;
        this.h[0] &= 8191;
        this.h[1] += c;
        c = this.h[1] >>> 13;
        this.h[1] &= 8191;
        this.h[2] += c;
        g[0] = this.h[0] + 5;
        c = g[0] >>> 13;
        g[0] &= 8191;
        for (i = 1; i < 10; i++) {
          g[i] = this.h[i] + c;
          c = g[i] >>> 13;
          g[i] &= 8191;
        }
        g[9] -= 1 << 13;
        mask = (c ^ 1) - 1;
        for (i = 0; i < 10; i++) g[i] &= mask;
        mask = ~mask;
        for (i = 0; i < 10; i++) this.h[i] = this.h[i] & mask | g[i];
        this.h[0] = (this.h[0] | this.h[1] << 13) & 65535;
        this.h[1] = (this.h[1] >>> 3 | this.h[2] << 10) & 65535;
        this.h[2] = (this.h[2] >>> 6 | this.h[3] << 7) & 65535;
        this.h[3] = (this.h[3] >>> 9 | this.h[4] << 4) & 65535;
        this.h[4] = (this.h[4] >>> 12 | this.h[5] << 1 | this.h[6] << 14) & 65535;
        this.h[5] = (this.h[6] >>> 2 | this.h[7] << 11) & 65535;
        this.h[6] = (this.h[7] >>> 5 | this.h[8] << 8) & 65535;
        this.h[7] = (this.h[8] >>> 8 | this.h[9] << 5) & 65535;
        f = this.h[0] + this.pad[0];
        this.h[0] = f & 65535;
        for (i = 1; i < 8; i++) {
          f = (this.h[i] + this.pad[i] | 0) + (f >>> 16) | 0;
          this.h[i] = f & 65535;
        }
        mac[macpos + 0] = this.h[0] >>> 0 & 255;
        mac[macpos + 1] = this.h[0] >>> 8 & 255;
        mac[macpos + 2] = this.h[1] >>> 0 & 255;
        mac[macpos + 3] = this.h[1] >>> 8 & 255;
        mac[macpos + 4] = this.h[2] >>> 0 & 255;
        mac[macpos + 5] = this.h[2] >>> 8 & 255;
        mac[macpos + 6] = this.h[3] >>> 0 & 255;
        mac[macpos + 7] = this.h[3] >>> 8 & 255;
        mac[macpos + 8] = this.h[4] >>> 0 & 255;
        mac[macpos + 9] = this.h[4] >>> 8 & 255;
        mac[macpos + 10] = this.h[5] >>> 0 & 255;
        mac[macpos + 11] = this.h[5] >>> 8 & 255;
        mac[macpos + 12] = this.h[6] >>> 0 & 255;
        mac[macpos + 13] = this.h[6] >>> 8 & 255;
        mac[macpos + 14] = this.h[7] >>> 0 & 255;
        mac[macpos + 15] = this.h[7] >>> 8 & 255;
      };
      poly1305.prototype.update = function(m, mpos, bytes) {
        var i, want;
        if (this.leftover) {
          want = 16 - this.leftover;
          if (want > bytes)
            want = bytes;
          for (i = 0; i < want; i++)
            this.buffer[this.leftover + i] = m[mpos + i];
          bytes -= want;
          mpos += want;
          this.leftover += want;
          if (this.leftover < 16)
            return;
          this.blocks(this.buffer, 0, 16);
          this.leftover = 0;
        }
        if (bytes >= 16) {
          want = bytes - bytes % 16;
          this.blocks(m, mpos, want);
          mpos += want;
          bytes -= want;
        }
        if (bytes) {
          for (i = 0; i < bytes; i++)
            this.buffer[this.leftover + i] = m[mpos + i];
          this.leftover += bytes;
        }
      };
      function crypto_onetimeauth(out, outpos, m, mpos, n, k) {
        var s = new poly1305(k);
        s.update(m, mpos, n);
        s.finish(out, outpos);
        return 0;
      }
      function crypto_onetimeauth_verify(h, hpos, m, mpos, n, k) {
        var x = new Uint8Array(16);
        crypto_onetimeauth(x, 0, m, mpos, n, k);
        return crypto_verify_16(h, hpos, x, 0);
      }
      function crypto_secretbox(c, m, d, n, k) {
        var i;
        if (d < 32) return -1;
        crypto_stream_xor(c, 0, m, 0, d, n, k);
        crypto_onetimeauth(c, 16, c, 32, d - 32, c);
        for (i = 0; i < 16; i++) c[i] = 0;
        return 0;
      }
      function crypto_secretbox_open(m, c, d, n, k) {
        var i;
        var x = new Uint8Array(32);
        if (d < 32) return -1;
        crypto_stream(x, 0, 32, n, k);
        if (crypto_onetimeauth_verify(c, 16, c, 32, d - 32, x) !== 0) return -1;
        crypto_stream_xor(m, 0, c, 0, d, n, k);
        for (i = 0; i < 32; i++) m[i] = 0;
        return 0;
      }
      function set25519(r, a) {
        var i;
        for (i = 0; i < 16; i++) r[i] = a[i] | 0;
      }
      function car25519(o) {
        var i, v, c = 1;
        for (i = 0; i < 16; i++) {
          v = o[i] + c + 65535;
          c = Math.floor(v / 65536);
          o[i] = v - c * 65536;
        }
        o[0] += c - 1 + 37 * (c - 1);
      }
      function sel25519(p, q, b) {
        var t, c = ~(b - 1);
        for (var i = 0; i < 16; i++) {
          t = c & (p[i] ^ q[i]);
          p[i] ^= t;
          q[i] ^= t;
        }
      }
      function pack25519(o, n) {
        var i, j, b;
        var m = gf(), t = gf();
        for (i = 0; i < 16; i++) t[i] = n[i];
        car25519(t);
        car25519(t);
        car25519(t);
        for (j = 0; j < 2; j++) {
          m[0] = t[0] - 65517;
          for (i = 1; i < 15; i++) {
            m[i] = t[i] - 65535 - (m[i - 1] >> 16 & 1);
            m[i - 1] &= 65535;
          }
          m[15] = t[15] - 32767 - (m[14] >> 16 & 1);
          b = m[15] >> 16 & 1;
          m[14] &= 65535;
          sel25519(t, m, 1 - b);
        }
        for (i = 0; i < 16; i++) {
          o[2 * i] = t[i] & 255;
          o[2 * i + 1] = t[i] >> 8;
        }
      }
      function neq25519(a, b) {
        var c = new Uint8Array(32), d = new Uint8Array(32);
        pack25519(c, a);
        pack25519(d, b);
        return crypto_verify_32(c, 0, d, 0);
      }
      function par25519(a) {
        var d = new Uint8Array(32);
        pack25519(d, a);
        return d[0] & 1;
      }
      function unpack25519(o, n) {
        var i;
        for (i = 0; i < 16; i++) o[i] = n[2 * i] + (n[2 * i + 1] << 8);
        o[15] &= 32767;
      }
      function A(o, a, b) {
        for (var i = 0; i < 16; i++) o[i] = a[i] + b[i];
      }
      function Z(o, a, b) {
        for (var i = 0; i < 16; i++) o[i] = a[i] - b[i];
      }
      function M(o, a, b) {
        var v, c, t0 = 0, t1 = 0, t2 = 0, t3 = 0, t4 = 0, t5 = 0, t6 = 0, t7 = 0, t8 = 0, t9 = 0, t10 = 0, t11 = 0, t12 = 0, t13 = 0, t14 = 0, t15 = 0, t16 = 0, t17 = 0, t18 = 0, t19 = 0, t20 = 0, t21 = 0, t22 = 0, t23 = 0, t24 = 0, t25 = 0, t26 = 0, t27 = 0, t28 = 0, t29 = 0, t30 = 0, b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3], b4 = b[4], b5 = b[5], b6 = b[6], b7 = b[7], b8 = b[8], b9 = b[9], b10 = b[10], b11 = b[11], b12 = b[12], b13 = b[13], b14 = b[14], b15 = b[15];
        v = a[0];
        t0 += v * b0;
        t1 += v * b1;
        t2 += v * b2;
        t3 += v * b3;
        t4 += v * b4;
        t5 += v * b5;
        t6 += v * b6;
        t7 += v * b7;
        t8 += v * b8;
        t9 += v * b9;
        t10 += v * b10;
        t11 += v * b11;
        t12 += v * b12;
        t13 += v * b13;
        t14 += v * b14;
        t15 += v * b15;
        v = a[1];
        t1 += v * b0;
        t2 += v * b1;
        t3 += v * b2;
        t4 += v * b3;
        t5 += v * b4;
        t6 += v * b5;
        t7 += v * b6;
        t8 += v * b7;
        t9 += v * b8;
        t10 += v * b9;
        t11 += v * b10;
        t12 += v * b11;
        t13 += v * b12;
        t14 += v * b13;
        t15 += v * b14;
        t16 += v * b15;
        v = a[2];
        t2 += v * b0;
        t3 += v * b1;
        t4 += v * b2;
        t5 += v * b3;
        t6 += v * b4;
        t7 += v * b5;
        t8 += v * b6;
        t9 += v * b7;
        t10 += v * b8;
        t11 += v * b9;
        t12 += v * b10;
        t13 += v * b11;
        t14 += v * b12;
        t15 += v * b13;
        t16 += v * b14;
        t17 += v * b15;
        v = a[3];
        t3 += v * b0;
        t4 += v * b1;
        t5 += v * b2;
        t6 += v * b3;
        t7 += v * b4;
        t8 += v * b5;
        t9 += v * b6;
        t10 += v * b7;
        t11 += v * b8;
        t12 += v * b9;
        t13 += v * b10;
        t14 += v * b11;
        t15 += v * b12;
        t16 += v * b13;
        t17 += v * b14;
        t18 += v * b15;
        v = a[4];
        t4 += v * b0;
        t5 += v * b1;
        t6 += v * b2;
        t7 += v * b3;
        t8 += v * b4;
        t9 += v * b5;
        t10 += v * b6;
        t11 += v * b7;
        t12 += v * b8;
        t13 += v * b9;
        t14 += v * b10;
        t15 += v * b11;
        t16 += v * b12;
        t17 += v * b13;
        t18 += v * b14;
        t19 += v * b15;
        v = a[5];
        t5 += v * b0;
        t6 += v * b1;
        t7 += v * b2;
        t8 += v * b3;
        t9 += v * b4;
        t10 += v * b5;
        t11 += v * b6;
        t12 += v * b7;
        t13 += v * b8;
        t14 += v * b9;
        t15 += v * b10;
        t16 += v * b11;
        t17 += v * b12;
        t18 += v * b13;
        t19 += v * b14;
        t20 += v * b15;
        v = a[6];
        t6 += v * b0;
        t7 += v * b1;
        t8 += v * b2;
        t9 += v * b3;
        t10 += v * b4;
        t11 += v * b5;
        t12 += v * b6;
        t13 += v * b7;
        t14 += v * b8;
        t15 += v * b9;
        t16 += v * b10;
        t17 += v * b11;
        t18 += v * b12;
        t19 += v * b13;
        t20 += v * b14;
        t21 += v * b15;
        v = a[7];
        t7 += v * b0;
        t8 += v * b1;
        t9 += v * b2;
        t10 += v * b3;
        t11 += v * b4;
        t12 += v * b5;
        t13 += v * b6;
        t14 += v * b7;
        t15 += v * b8;
        t16 += v * b9;
        t17 += v * b10;
        t18 += v * b11;
        t19 += v * b12;
        t20 += v * b13;
        t21 += v * b14;
        t22 += v * b15;
        v = a[8];
        t8 += v * b0;
        t9 += v * b1;
        t10 += v * b2;
        t11 += v * b3;
        t12 += v * b4;
        t13 += v * b5;
        t14 += v * b6;
        t15 += v * b7;
        t16 += v * b8;
        t17 += v * b9;
        t18 += v * b10;
        t19 += v * b11;
        t20 += v * b12;
        t21 += v * b13;
        t22 += v * b14;
        t23 += v * b15;
        v = a[9];
        t9 += v * b0;
        t10 += v * b1;
        t11 += v * b2;
        t12 += v * b3;
        t13 += v * b4;
        t14 += v * b5;
        t15 += v * b6;
        t16 += v * b7;
        t17 += v * b8;
        t18 += v * b9;
        t19 += v * b10;
        t20 += v * b11;
        t21 += v * b12;
        t22 += v * b13;
        t23 += v * b14;
        t24 += v * b15;
        v = a[10];
        t10 += v * b0;
        t11 += v * b1;
        t12 += v * b2;
        t13 += v * b3;
        t14 += v * b4;
        t15 += v * b5;
        t16 += v * b6;
        t17 += v * b7;
        t18 += v * b8;
        t19 += v * b9;
        t20 += v * b10;
        t21 += v * b11;
        t22 += v * b12;
        t23 += v * b13;
        t24 += v * b14;
        t25 += v * b15;
        v = a[11];
        t11 += v * b0;
        t12 += v * b1;
        t13 += v * b2;
        t14 += v * b3;
        t15 += v * b4;
        t16 += v * b5;
        t17 += v * b6;
        t18 += v * b7;
        t19 += v * b8;
        t20 += v * b9;
        t21 += v * b10;
        t22 += v * b11;
        t23 += v * b12;
        t24 += v * b13;
        t25 += v * b14;
        t26 += v * b15;
        v = a[12];
        t12 += v * b0;
        t13 += v * b1;
        t14 += v * b2;
        t15 += v * b3;
        t16 += v * b4;
        t17 += v * b5;
        t18 += v * b6;
        t19 += v * b7;
        t20 += v * b8;
        t21 += v * b9;
        t22 += v * b10;
        t23 += v * b11;
        t24 += v * b12;
        t25 += v * b13;
        t26 += v * b14;
        t27 += v * b15;
        v = a[13];
        t13 += v * b0;
        t14 += v * b1;
        t15 += v * b2;
        t16 += v * b3;
        t17 += v * b4;
        t18 += v * b5;
        t19 += v * b6;
        t20 += v * b7;
        t21 += v * b8;
        t22 += v * b9;
        t23 += v * b10;
        t24 += v * b11;
        t25 += v * b12;
        t26 += v * b13;
        t27 += v * b14;
        t28 += v * b15;
        v = a[14];
        t14 += v * b0;
        t15 += v * b1;
        t16 += v * b2;
        t17 += v * b3;
        t18 += v * b4;
        t19 += v * b5;
        t20 += v * b6;
        t21 += v * b7;
        t22 += v * b8;
        t23 += v * b9;
        t24 += v * b10;
        t25 += v * b11;
        t26 += v * b12;
        t27 += v * b13;
        t28 += v * b14;
        t29 += v * b15;
        v = a[15];
        t15 += v * b0;
        t16 += v * b1;
        t17 += v * b2;
        t18 += v * b3;
        t19 += v * b4;
        t20 += v * b5;
        t21 += v * b6;
        t22 += v * b7;
        t23 += v * b8;
        t24 += v * b9;
        t25 += v * b10;
        t26 += v * b11;
        t27 += v * b12;
        t28 += v * b13;
        t29 += v * b14;
        t30 += v * b15;
        t0 += 38 * t16;
        t1 += 38 * t17;
        t2 += 38 * t18;
        t3 += 38 * t19;
        t4 += 38 * t20;
        t5 += 38 * t21;
        t6 += 38 * t22;
        t7 += 38 * t23;
        t8 += 38 * t24;
        t9 += 38 * t25;
        t10 += 38 * t26;
        t11 += 38 * t27;
        t12 += 38 * t28;
        t13 += 38 * t29;
        t14 += 38 * t30;
        c = 1;
        v = t0 + c + 65535;
        c = Math.floor(v / 65536);
        t0 = v - c * 65536;
        v = t1 + c + 65535;
        c = Math.floor(v / 65536);
        t1 = v - c * 65536;
        v = t2 + c + 65535;
        c = Math.floor(v / 65536);
        t2 = v - c * 65536;
        v = t3 + c + 65535;
        c = Math.floor(v / 65536);
        t3 = v - c * 65536;
        v = t4 + c + 65535;
        c = Math.floor(v / 65536);
        t4 = v - c * 65536;
        v = t5 + c + 65535;
        c = Math.floor(v / 65536);
        t5 = v - c * 65536;
        v = t6 + c + 65535;
        c = Math.floor(v / 65536);
        t6 = v - c * 65536;
        v = t7 + c + 65535;
        c = Math.floor(v / 65536);
        t7 = v - c * 65536;
        v = t8 + c + 65535;
        c = Math.floor(v / 65536);
        t8 = v - c * 65536;
        v = t9 + c + 65535;
        c = Math.floor(v / 65536);
        t9 = v - c * 65536;
        v = t10 + c + 65535;
        c = Math.floor(v / 65536);
        t10 = v - c * 65536;
        v = t11 + c + 65535;
        c = Math.floor(v / 65536);
        t11 = v - c * 65536;
        v = t12 + c + 65535;
        c = Math.floor(v / 65536);
        t12 = v - c * 65536;
        v = t13 + c + 65535;
        c = Math.floor(v / 65536);
        t13 = v - c * 65536;
        v = t14 + c + 65535;
        c = Math.floor(v / 65536);
        t14 = v - c * 65536;
        v = t15 + c + 65535;
        c = Math.floor(v / 65536);
        t15 = v - c * 65536;
        t0 += c - 1 + 37 * (c - 1);
        c = 1;
        v = t0 + c + 65535;
        c = Math.floor(v / 65536);
        t0 = v - c * 65536;
        v = t1 + c + 65535;
        c = Math.floor(v / 65536);
        t1 = v - c * 65536;
        v = t2 + c + 65535;
        c = Math.floor(v / 65536);
        t2 = v - c * 65536;
        v = t3 + c + 65535;
        c = Math.floor(v / 65536);
        t3 = v - c * 65536;
        v = t4 + c + 65535;
        c = Math.floor(v / 65536);
        t4 = v - c * 65536;
        v = t5 + c + 65535;
        c = Math.floor(v / 65536);
        t5 = v - c * 65536;
        v = t6 + c + 65535;
        c = Math.floor(v / 65536);
        t6 = v - c * 65536;
        v = t7 + c + 65535;
        c = Math.floor(v / 65536);
        t7 = v - c * 65536;
        v = t8 + c + 65535;
        c = Math.floor(v / 65536);
        t8 = v - c * 65536;
        v = t9 + c + 65535;
        c = Math.floor(v / 65536);
        t9 = v - c * 65536;
        v = t10 + c + 65535;
        c = Math.floor(v / 65536);
        t10 = v - c * 65536;
        v = t11 + c + 65535;
        c = Math.floor(v / 65536);
        t11 = v - c * 65536;
        v = t12 + c + 65535;
        c = Math.floor(v / 65536);
        t12 = v - c * 65536;
        v = t13 + c + 65535;
        c = Math.floor(v / 65536);
        t13 = v - c * 65536;
        v = t14 + c + 65535;
        c = Math.floor(v / 65536);
        t14 = v - c * 65536;
        v = t15 + c + 65535;
        c = Math.floor(v / 65536);
        t15 = v - c * 65536;
        t0 += c - 1 + 37 * (c - 1);
        o[0] = t0;
        o[1] = t1;
        o[2] = t2;
        o[3] = t3;
        o[4] = t4;
        o[5] = t5;
        o[6] = t6;
        o[7] = t7;
        o[8] = t8;
        o[9] = t9;
        o[10] = t10;
        o[11] = t11;
        o[12] = t12;
        o[13] = t13;
        o[14] = t14;
        o[15] = t15;
      }
      function S(o, a) {
        M(o, a, a);
      }
      function inv25519(o, i) {
        var c = gf();
        var a;
        for (a = 0; a < 16; a++) c[a] = i[a];
        for (a = 253; a >= 0; a--) {
          S(c, c);
          if (a !== 2 && a !== 4) M(c, c, i);
        }
        for (a = 0; a < 16; a++) o[a] = c[a];
      }
      function pow2523(o, i) {
        var c = gf();
        var a;
        for (a = 0; a < 16; a++) c[a] = i[a];
        for (a = 250; a >= 0; a--) {
          S(c, c);
          if (a !== 1) M(c, c, i);
        }
        for (a = 0; a < 16; a++) o[a] = c[a];
      }
      function crypto_scalarmult(q, n, p) {
        var z = new Uint8Array(32);
        var x = new Float64Array(80), r, i;
        var a = gf(), b = gf(), c = gf(), d = gf(), e = gf(), f = gf();
        for (i = 0; i < 31; i++) z[i] = n[i];
        z[31] = n[31] & 127 | 64;
        z[0] &= 248;
        unpack25519(x, p);
        for (i = 0; i < 16; i++) {
          b[i] = x[i];
          d[i] = a[i] = c[i] = 0;
        }
        a[0] = d[0] = 1;
        for (i = 254; i >= 0; --i) {
          r = z[i >>> 3] >>> (i & 7) & 1;
          sel25519(a, b, r);
          sel25519(c, d, r);
          A(e, a, c);
          Z(a, a, c);
          A(c, b, d);
          Z(b, b, d);
          S(d, e);
          S(f, a);
          M(a, c, a);
          M(c, b, e);
          A(e, a, c);
          Z(a, a, c);
          S(b, a);
          Z(c, d, f);
          M(a, c, _121665);
          A(a, a, d);
          M(c, c, a);
          M(a, d, f);
          M(d, b, x);
          S(b, e);
          sel25519(a, b, r);
          sel25519(c, d, r);
        }
        for (i = 0; i < 16; i++) {
          x[i + 16] = a[i];
          x[i + 32] = c[i];
          x[i + 48] = b[i];
          x[i + 64] = d[i];
        }
        var x32 = x.subarray(32);
        var x16 = x.subarray(16);
        inv25519(x32, x32);
        M(x16, x16, x32);
        pack25519(q, x16);
        return 0;
      }
      function crypto_scalarmult_base(q, n) {
        return crypto_scalarmult(q, n, _9);
      }
      function crypto_box_keypair(y, x) {
        randombytes(x, 32);
        return crypto_scalarmult_base(y, x);
      }
      function crypto_box_beforenm(k, y, x) {
        var s = new Uint8Array(32);
        crypto_scalarmult(s, x, y);
        return crypto_core_hsalsa20(k, _0, s, sigma);
      }
      var crypto_box_afternm = crypto_secretbox;
      var crypto_box_open_afternm = crypto_secretbox_open;
      function crypto_box(c, m, d, n, y, x) {
        var k = new Uint8Array(32);
        crypto_box_beforenm(k, y, x);
        return crypto_box_afternm(c, m, d, n, k);
      }
      function crypto_box_open(m, c, d, n, y, x) {
        var k = new Uint8Array(32);
        crypto_box_beforenm(k, y, x);
        return crypto_box_open_afternm(m, c, d, n, k);
      }
      var K = [
        1116352408,
        3609767458,
        1899447441,
        602891725,
        3049323471,
        3964484399,
        3921009573,
        2173295548,
        961987163,
        4081628472,
        1508970993,
        3053834265,
        2453635748,
        2937671579,
        2870763221,
        3664609560,
        3624381080,
        2734883394,
        310598401,
        1164996542,
        607225278,
        1323610764,
        1426881987,
        3590304994,
        1925078388,
        4068182383,
        2162078206,
        991336113,
        2614888103,
        633803317,
        3248222580,
        3479774868,
        3835390401,
        2666613458,
        4022224774,
        944711139,
        264347078,
        2341262773,
        604807628,
        2007800933,
        770255983,
        1495990901,
        1249150122,
        1856431235,
        1555081692,
        3175218132,
        1996064986,
        2198950837,
        2554220882,
        3999719339,
        2821834349,
        766784016,
        2952996808,
        2566594879,
        3210313671,
        3203337956,
        3336571891,
        1034457026,
        3584528711,
        2466948901,
        113926993,
        3758326383,
        338241895,
        168717936,
        666307205,
        1188179964,
        773529912,
        1546045734,
        1294757372,
        1522805485,
        1396182291,
        2643833823,
        1695183700,
        2343527390,
        1986661051,
        1014477480,
        2177026350,
        1206759142,
        2456956037,
        344077627,
        2730485921,
        1290863460,
        2820302411,
        3158454273,
        3259730800,
        3505952657,
        3345764771,
        106217008,
        3516065817,
        3606008344,
        3600352804,
        1432725776,
        4094571909,
        1467031594,
        275423344,
        851169720,
        430227734,
        3100823752,
        506948616,
        1363258195,
        659060556,
        3750685593,
        883997877,
        3785050280,
        958139571,
        3318307427,
        1322822218,
        3812723403,
        1537002063,
        2003034995,
        1747873779,
        3602036899,
        1955562222,
        1575990012,
        2024104815,
        1125592928,
        2227730452,
        2716904306,
        2361852424,
        442776044,
        2428436474,
        593698344,
        2756734187,
        3733110249,
        3204031479,
        2999351573,
        3329325298,
        3815920427,
        3391569614,
        3928383900,
        3515267271,
        566280711,
        3940187606,
        3454069534,
        4118630271,
        4000239992,
        116418474,
        1914138554,
        174292421,
        2731055270,
        289380356,
        3203993006,
        460393269,
        320620315,
        685471733,
        587496836,
        852142971,
        1086792851,
        1017036298,
        365543100,
        1126000580,
        2618297676,
        1288033470,
        3409855158,
        1501505948,
        4234509866,
        1607167915,
        987167468,
        1816402316,
        1246189591
      ];
      function crypto_hashblocks_hl(hh, hl, m, n) {
        var wh = new Int32Array(16), wl = new Int32Array(16), bh0, bh1, bh2, bh3, bh4, bh5, bh6, bh7, bl0, bl1, bl2, bl3, bl4, bl5, bl6, bl7, th, tl, i, j, h, l, a, b, c, d;
        var ah0 = hh[0], ah1 = hh[1], ah2 = hh[2], ah3 = hh[3], ah4 = hh[4], ah5 = hh[5], ah6 = hh[6], ah7 = hh[7], al0 = hl[0], al1 = hl[1], al2 = hl[2], al3 = hl[3], al4 = hl[4], al5 = hl[5], al6 = hl[6], al7 = hl[7];
        var pos = 0;
        while (n >= 128) {
          for (i = 0; i < 16; i++) {
            j = 8 * i + pos;
            wh[i] = m[j + 0] << 24 | m[j + 1] << 16 | m[j + 2] << 8 | m[j + 3];
            wl[i] = m[j + 4] << 24 | m[j + 5] << 16 | m[j + 6] << 8 | m[j + 7];
          }
          for (i = 0; i < 80; i++) {
            bh0 = ah0;
            bh1 = ah1;
            bh2 = ah2;
            bh3 = ah3;
            bh4 = ah4;
            bh5 = ah5;
            bh6 = ah6;
            bh7 = ah7;
            bl0 = al0;
            bl1 = al1;
            bl2 = al2;
            bl3 = al3;
            bl4 = al4;
            bl5 = al5;
            bl6 = al6;
            bl7 = al7;
            h = ah7;
            l = al7;
            a = l & 65535;
            b = l >>> 16;
            c = h & 65535;
            d = h >>> 16;
            h = (ah4 >>> 14 | al4 << 32 - 14) ^ (ah4 >>> 18 | al4 << 32 - 18) ^ (al4 >>> 41 - 32 | ah4 << 32 - (41 - 32));
            l = (al4 >>> 14 | ah4 << 32 - 14) ^ (al4 >>> 18 | ah4 << 32 - 18) ^ (ah4 >>> 41 - 32 | al4 << 32 - (41 - 32));
            a += l & 65535;
            b += l >>> 16;
            c += h & 65535;
            d += h >>> 16;
            h = ah4 & ah5 ^ ~ah4 & ah6;
            l = al4 & al5 ^ ~al4 & al6;
            a += l & 65535;
            b += l >>> 16;
            c += h & 65535;
            d += h >>> 16;
            h = K[i * 2];
            l = K[i * 2 + 1];
            a += l & 65535;
            b += l >>> 16;
            c += h & 65535;
            d += h >>> 16;
            h = wh[i % 16];
            l = wl[i % 16];
            a += l & 65535;
            b += l >>> 16;
            c += h & 65535;
            d += h >>> 16;
            b += a >>> 16;
            c += b >>> 16;
            d += c >>> 16;
            th = c & 65535 | d << 16;
            tl = a & 65535 | b << 16;
            h = th;
            l = tl;
            a = l & 65535;
            b = l >>> 16;
            c = h & 65535;
            d = h >>> 16;
            h = (ah0 >>> 28 | al0 << 32 - 28) ^ (al0 >>> 34 - 32 | ah0 << 32 - (34 - 32)) ^ (al0 >>> 39 - 32 | ah0 << 32 - (39 - 32));
            l = (al0 >>> 28 | ah0 << 32 - 28) ^ (ah0 >>> 34 - 32 | al0 << 32 - (34 - 32)) ^ (ah0 >>> 39 - 32 | al0 << 32 - (39 - 32));
            a += l & 65535;
            b += l >>> 16;
            c += h & 65535;
            d += h >>> 16;
            h = ah0 & ah1 ^ ah0 & ah2 ^ ah1 & ah2;
            l = al0 & al1 ^ al0 & al2 ^ al1 & al2;
            a += l & 65535;
            b += l >>> 16;
            c += h & 65535;
            d += h >>> 16;
            b += a >>> 16;
            c += b >>> 16;
            d += c >>> 16;
            bh7 = c & 65535 | d << 16;
            bl7 = a & 65535 | b << 16;
            h = bh3;
            l = bl3;
            a = l & 65535;
            b = l >>> 16;
            c = h & 65535;
            d = h >>> 16;
            h = th;
            l = tl;
            a += l & 65535;
            b += l >>> 16;
            c += h & 65535;
            d += h >>> 16;
            b += a >>> 16;
            c += b >>> 16;
            d += c >>> 16;
            bh3 = c & 65535 | d << 16;
            bl3 = a & 65535 | b << 16;
            ah1 = bh0;
            ah2 = bh1;
            ah3 = bh2;
            ah4 = bh3;
            ah5 = bh4;
            ah6 = bh5;
            ah7 = bh6;
            ah0 = bh7;
            al1 = bl0;
            al2 = bl1;
            al3 = bl2;
            al4 = bl3;
            al5 = bl4;
            al6 = bl5;
            al7 = bl6;
            al0 = bl7;
            if (i % 16 === 15) {
              for (j = 0; j < 16; j++) {
                h = wh[j];
                l = wl[j];
                a = l & 65535;
                b = l >>> 16;
                c = h & 65535;
                d = h >>> 16;
                h = wh[(j + 9) % 16];
                l = wl[(j + 9) % 16];
                a += l & 65535;
                b += l >>> 16;
                c += h & 65535;
                d += h >>> 16;
                th = wh[(j + 1) % 16];
                tl = wl[(j + 1) % 16];
                h = (th >>> 1 | tl << 32 - 1) ^ (th >>> 8 | tl << 32 - 8) ^ th >>> 7;
                l = (tl >>> 1 | th << 32 - 1) ^ (tl >>> 8 | th << 32 - 8) ^ (tl >>> 7 | th << 32 - 7);
                a += l & 65535;
                b += l >>> 16;
                c += h & 65535;
                d += h >>> 16;
                th = wh[(j + 14) % 16];
                tl = wl[(j + 14) % 16];
                h = (th >>> 19 | tl << 32 - 19) ^ (tl >>> 61 - 32 | th << 32 - (61 - 32)) ^ th >>> 6;
                l = (tl >>> 19 | th << 32 - 19) ^ (th >>> 61 - 32 | tl << 32 - (61 - 32)) ^ (tl >>> 6 | th << 32 - 6);
                a += l & 65535;
                b += l >>> 16;
                c += h & 65535;
                d += h >>> 16;
                b += a >>> 16;
                c += b >>> 16;
                d += c >>> 16;
                wh[j] = c & 65535 | d << 16;
                wl[j] = a & 65535 | b << 16;
              }
            }
          }
          h = ah0;
          l = al0;
          a = l & 65535;
          b = l >>> 16;
          c = h & 65535;
          d = h >>> 16;
          h = hh[0];
          l = hl[0];
          a += l & 65535;
          b += l >>> 16;
          c += h & 65535;
          d += h >>> 16;
          b += a >>> 16;
          c += b >>> 16;
          d += c >>> 16;
          hh[0] = ah0 = c & 65535 | d << 16;
          hl[0] = al0 = a & 65535 | b << 16;
          h = ah1;
          l = al1;
          a = l & 65535;
          b = l >>> 16;
          c = h & 65535;
          d = h >>> 16;
          h = hh[1];
          l = hl[1];
          a += l & 65535;
          b += l >>> 16;
          c += h & 65535;
          d += h >>> 16;
          b += a >>> 16;
          c += b >>> 16;
          d += c >>> 16;
          hh[1] = ah1 = c & 65535 | d << 16;
          hl[1] = al1 = a & 65535 | b << 16;
          h = ah2;
          l = al2;
          a = l & 65535;
          b = l >>> 16;
          c = h & 65535;
          d = h >>> 16;
          h = hh[2];
          l = hl[2];
          a += l & 65535;
          b += l >>> 16;
          c += h & 65535;
          d += h >>> 16;
          b += a >>> 16;
          c += b >>> 16;
          d += c >>> 16;
          hh[2] = ah2 = c & 65535 | d << 16;
          hl[2] = al2 = a & 65535 | b << 16;
          h = ah3;
          l = al3;
          a = l & 65535;
          b = l >>> 16;
          c = h & 65535;
          d = h >>> 16;
          h = hh[3];
          l = hl[3];
          a += l & 65535;
          b += l >>> 16;
          c += h & 65535;
          d += h >>> 16;
          b += a >>> 16;
          c += b >>> 16;
          d += c >>> 16;
          hh[3] = ah3 = c & 65535 | d << 16;
          hl[3] = al3 = a & 65535 | b << 16;
          h = ah4;
          l = al4;
          a = l & 65535;
          b = l >>> 16;
          c = h & 65535;
          d = h >>> 16;
          h = hh[4];
          l = hl[4];
          a += l & 65535;
          b += l >>> 16;
          c += h & 65535;
          d += h >>> 16;
          b += a >>> 16;
          c += b >>> 16;
          d += c >>> 16;
          hh[4] = ah4 = c & 65535 | d << 16;
          hl[4] = al4 = a & 65535 | b << 16;
          h = ah5;
          l = al5;
          a = l & 65535;
          b = l >>> 16;
          c = h & 65535;
          d = h >>> 16;
          h = hh[5];
          l = hl[5];
          a += l & 65535;
          b += l >>> 16;
          c += h & 65535;
          d += h >>> 16;
          b += a >>> 16;
          c += b >>> 16;
          d += c >>> 16;
          hh[5] = ah5 = c & 65535 | d << 16;
          hl[5] = al5 = a & 65535 | b << 16;
          h = ah6;
          l = al6;
          a = l & 65535;
          b = l >>> 16;
          c = h & 65535;
          d = h >>> 16;
          h = hh[6];
          l = hl[6];
          a += l & 65535;
          b += l >>> 16;
          c += h & 65535;
          d += h >>> 16;
          b += a >>> 16;
          c += b >>> 16;
          d += c >>> 16;
          hh[6] = ah6 = c & 65535 | d << 16;
          hl[6] = al6 = a & 65535 | b << 16;
          h = ah7;
          l = al7;
          a = l & 65535;
          b = l >>> 16;
          c = h & 65535;
          d = h >>> 16;
          h = hh[7];
          l = hl[7];
          a += l & 65535;
          b += l >>> 16;
          c += h & 65535;
          d += h >>> 16;
          b += a >>> 16;
          c += b >>> 16;
          d += c >>> 16;
          hh[7] = ah7 = c & 65535 | d << 16;
          hl[7] = al7 = a & 65535 | b << 16;
          pos += 128;
          n -= 128;
        }
        return n;
      }
      function crypto_hash(out, m, n) {
        var hh = new Int32Array(8), hl = new Int32Array(8), x = new Uint8Array(256), i, b = n;
        hh[0] = 1779033703;
        hh[1] = 3144134277;
        hh[2] = 1013904242;
        hh[3] = 2773480762;
        hh[4] = 1359893119;
        hh[5] = 2600822924;
        hh[6] = 528734635;
        hh[7] = 1541459225;
        hl[0] = 4089235720;
        hl[1] = 2227873595;
        hl[2] = 4271175723;
        hl[3] = 1595750129;
        hl[4] = 2917565137;
        hl[5] = 725511199;
        hl[6] = 4215389547;
        hl[7] = 327033209;
        crypto_hashblocks_hl(hh, hl, m, n);
        n %= 128;
        for (i = 0; i < n; i++) x[i] = m[b - n + i];
        x[n] = 128;
        n = 256 - 128 * (n < 112 ? 1 : 0);
        x[n - 9] = 0;
        ts64(x, n - 8, b / 536870912 | 0, b << 3);
        crypto_hashblocks_hl(hh, hl, x, n);
        for (i = 0; i < 8; i++) ts64(out, 8 * i, hh[i], hl[i]);
        return 0;
      }
      function add(p, q) {
        var a = gf(), b = gf(), c = gf(), d = gf(), e = gf(), f = gf(), g = gf(), h = gf(), t = gf();
        Z(a, p[1], p[0]);
        Z(t, q[1], q[0]);
        M(a, a, t);
        A(b, p[0], p[1]);
        A(t, q[0], q[1]);
        M(b, b, t);
        M(c, p[3], q[3]);
        M(c, c, D2);
        M(d, p[2], q[2]);
        A(d, d, d);
        Z(e, b, a);
        Z(f, d, c);
        A(g, d, c);
        A(h, b, a);
        M(p[0], e, f);
        M(p[1], h, g);
        M(p[2], g, f);
        M(p[3], e, h);
      }
      function cswap(p, q, b) {
        var i;
        for (i = 0; i < 4; i++) {
          sel25519(p[i], q[i], b);
        }
      }
      function pack(r, p) {
        var tx = gf(), ty = gf(), zi = gf();
        inv25519(zi, p[2]);
        M(tx, p[0], zi);
        M(ty, p[1], zi);
        pack25519(r, ty);
        r[31] ^= par25519(tx) << 7;
      }
      function scalarmult(p, q, s) {
        var b, i;
        set25519(p[0], gf0);
        set25519(p[1], gf1);
        set25519(p[2], gf1);
        set25519(p[3], gf0);
        for (i = 255; i >= 0; --i) {
          b = s[i / 8 | 0] >> (i & 7) & 1;
          cswap(p, q, b);
          add(q, p);
          add(p, p);
          cswap(p, q, b);
        }
      }
      function scalarbase(p, s) {
        var q = [gf(), gf(), gf(), gf()];
        set25519(q[0], X);
        set25519(q[1], Y);
        set25519(q[2], gf1);
        M(q[3], X, Y);
        scalarmult(p, q, s);
      }
      function crypto_sign_keypair(pk, sk, seeded) {
        var d = new Uint8Array(64);
        var p = [gf(), gf(), gf(), gf()];
        var i;
        if (!seeded) randombytes(sk, 32);
        crypto_hash(d, sk, 32);
        d[0] &= 248;
        d[31] &= 127;
        d[31] |= 64;
        scalarbase(p, d);
        pack(pk, p);
        for (i = 0; i < 32; i++) sk[i + 32] = pk[i];
        return 0;
      }
      var L = new Float64Array([237, 211, 245, 92, 26, 99, 18, 88, 214, 156, 247, 162, 222, 249, 222, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 16]);
      function modL(r, x) {
        var carry, i, j, k;
        for (i = 63; i >= 32; --i) {
          carry = 0;
          for (j = i - 32, k = i - 12; j < k; ++j) {
            x[j] += carry - 16 * x[i] * L[j - (i - 32)];
            carry = Math.floor((x[j] + 128) / 256);
            x[j] -= carry * 256;
          }
          x[j] += carry;
          x[i] = 0;
        }
        carry = 0;
        for (j = 0; j < 32; j++) {
          x[j] += carry - (x[31] >> 4) * L[j];
          carry = x[j] >> 8;
          x[j] &= 255;
        }
        for (j = 0; j < 32; j++) x[j] -= carry * L[j];
        for (i = 0; i < 32; i++) {
          x[i + 1] += x[i] >> 8;
          r[i] = x[i] & 255;
        }
      }
      function reduce(r) {
        var x = new Float64Array(64), i;
        for (i = 0; i < 64; i++) x[i] = r[i];
        for (i = 0; i < 64; i++) r[i] = 0;
        modL(r, x);
      }
      function crypto_sign(sm, m, n, sk) {
        var d = new Uint8Array(64), h = new Uint8Array(64), r = new Uint8Array(64);
        var i, j, x = new Float64Array(64);
        var p = [gf(), gf(), gf(), gf()];
        crypto_hash(d, sk, 32);
        d[0] &= 248;
        d[31] &= 127;
        d[31] |= 64;
        var smlen = n + 64;
        for (i = 0; i < n; i++) sm[64 + i] = m[i];
        for (i = 0; i < 32; i++) sm[32 + i] = d[32 + i];
        crypto_hash(r, sm.subarray(32), n + 32);
        reduce(r);
        scalarbase(p, r);
        pack(sm, p);
        for (i = 32; i < 64; i++) sm[i] = sk[i];
        crypto_hash(h, sm, n + 64);
        reduce(h);
        for (i = 0; i < 64; i++) x[i] = 0;
        for (i = 0; i < 32; i++) x[i] = r[i];
        for (i = 0; i < 32; i++) {
          for (j = 0; j < 32; j++) {
            x[i + j] += h[i] * d[j];
          }
        }
        modL(sm.subarray(32), x);
        return smlen;
      }
      function unpackneg(r, p) {
        var t = gf(), chk = gf(), num = gf(), den = gf(), den2 = gf(), den4 = gf(), den6 = gf();
        set25519(r[2], gf1);
        unpack25519(r[1], p);
        S(num, r[1]);
        M(den, num, D);
        Z(num, num, r[2]);
        A(den, r[2], den);
        S(den2, den);
        S(den4, den2);
        M(den6, den4, den2);
        M(t, den6, num);
        M(t, t, den);
        pow2523(t, t);
        M(t, t, num);
        M(t, t, den);
        M(t, t, den);
        M(r[0], t, den);
        S(chk, r[0]);
        M(chk, chk, den);
        if (neq25519(chk, num)) M(r[0], r[0], I);
        S(chk, r[0]);
        M(chk, chk, den);
        if (neq25519(chk, num)) return -1;
        if (par25519(r[0]) === p[31] >> 7) Z(r[0], gf0, r[0]);
        M(r[3], r[0], r[1]);
        return 0;
      }
      function crypto_sign_open(m, sm, n, pk) {
        var i;
        var t = new Uint8Array(32), h = new Uint8Array(64);
        var p = [gf(), gf(), gf(), gf()], q = [gf(), gf(), gf(), gf()];
        if (n < 64) return -1;
        if (unpackneg(q, pk)) return -1;
        for (i = 0; i < n; i++) m[i] = sm[i];
        for (i = 0; i < 32; i++) m[i + 32] = pk[i];
        crypto_hash(h, m, n);
        reduce(h);
        scalarmult(p, q, h);
        scalarbase(q, sm.subarray(32));
        add(p, q);
        pack(t, p);
        n -= 64;
        if (crypto_verify_32(sm, 0, t, 0)) {
          for (i = 0; i < n; i++) m[i] = 0;
          return -1;
        }
        for (i = 0; i < n; i++) m[i] = sm[i + 64];
        return n;
      }
      var crypto_secretbox_KEYBYTES = 32, crypto_secretbox_NONCEBYTES = 24, crypto_secretbox_ZEROBYTES = 32, crypto_secretbox_BOXZEROBYTES = 16, crypto_scalarmult_BYTES = 32, crypto_scalarmult_SCALARBYTES = 32, crypto_box_PUBLICKEYBYTES = 32, crypto_box_SECRETKEYBYTES = 32, crypto_box_BEFORENMBYTES = 32, crypto_box_NONCEBYTES = crypto_secretbox_NONCEBYTES, crypto_box_ZEROBYTES = crypto_secretbox_ZEROBYTES, crypto_box_BOXZEROBYTES = crypto_secretbox_BOXZEROBYTES, crypto_sign_BYTES = 64, crypto_sign_PUBLICKEYBYTES = 32, crypto_sign_SECRETKEYBYTES = 64, crypto_sign_SEEDBYTES = 32, crypto_hash_BYTES = 64;
      nacl2.lowlevel = {
        crypto_core_hsalsa20,
        crypto_stream_xor,
        crypto_stream,
        crypto_stream_salsa20_xor,
        crypto_stream_salsa20,
        crypto_onetimeauth,
        crypto_onetimeauth_verify,
        crypto_verify_16,
        crypto_verify_32,
        crypto_secretbox,
        crypto_secretbox_open,
        crypto_scalarmult,
        crypto_scalarmult_base,
        crypto_box_beforenm,
        crypto_box_afternm,
        crypto_box,
        crypto_box_open,
        crypto_box_keypair,
        crypto_hash,
        crypto_sign,
        crypto_sign_keypair,
        crypto_sign_open,
        crypto_secretbox_KEYBYTES,
        crypto_secretbox_NONCEBYTES,
        crypto_secretbox_ZEROBYTES,
        crypto_secretbox_BOXZEROBYTES,
        crypto_scalarmult_BYTES,
        crypto_scalarmult_SCALARBYTES,
        crypto_box_PUBLICKEYBYTES,
        crypto_box_SECRETKEYBYTES,
        crypto_box_BEFORENMBYTES,
        crypto_box_NONCEBYTES,
        crypto_box_ZEROBYTES,
        crypto_box_BOXZEROBYTES,
        crypto_sign_BYTES,
        crypto_sign_PUBLICKEYBYTES,
        crypto_sign_SECRETKEYBYTES,
        crypto_sign_SEEDBYTES,
        crypto_hash_BYTES,
        gf,
        D,
        L,
        pack25519,
        unpack25519,
        M,
        A,
        S,
        Z,
        pow2523,
        add,
        set25519,
        modL,
        scalarmult,
        scalarbase
      };
      function checkLengths(k, n) {
        if (k.length !== crypto_secretbox_KEYBYTES) throw new Error("bad key size");
        if (n.length !== crypto_secretbox_NONCEBYTES) throw new Error("bad nonce size");
      }
      function checkBoxLengths(pk, sk) {
        if (pk.length !== crypto_box_PUBLICKEYBYTES) throw new Error("bad public key size");
        if (sk.length !== crypto_box_SECRETKEYBYTES) throw new Error("bad secret key size");
      }
      function checkArrayTypes() {
        for (var i = 0; i < arguments.length; i++) {
          if (!(arguments[i] instanceof Uint8Array))
            throw new TypeError("unexpected type, use Uint8Array");
        }
      }
      function cleanup(arr) {
        for (var i = 0; i < arr.length; i++) arr[i] = 0;
      }
      nacl2.randomBytes = function(n) {
        var b = new Uint8Array(n);
        randombytes(b, n);
        return b;
      };
      nacl2.secretbox = function(msg, nonce, key) {
        checkArrayTypes(msg, nonce, key);
        checkLengths(key, nonce);
        var m = new Uint8Array(crypto_secretbox_ZEROBYTES + msg.length);
        var c = new Uint8Array(m.length);
        for (var i = 0; i < msg.length; i++) m[i + crypto_secretbox_ZEROBYTES] = msg[i];
        crypto_secretbox(c, m, m.length, nonce, key);
        return c.subarray(crypto_secretbox_BOXZEROBYTES);
      };
      nacl2.secretbox.open = function(box, nonce, key) {
        checkArrayTypes(box, nonce, key);
        checkLengths(key, nonce);
        var c = new Uint8Array(crypto_secretbox_BOXZEROBYTES + box.length);
        var m = new Uint8Array(c.length);
        for (var i = 0; i < box.length; i++) c[i + crypto_secretbox_BOXZEROBYTES] = box[i];
        if (c.length < 32) return null;
        if (crypto_secretbox_open(m, c, c.length, nonce, key) !== 0) return null;
        return m.subarray(crypto_secretbox_ZEROBYTES);
      };
      nacl2.secretbox.keyLength = crypto_secretbox_KEYBYTES;
      nacl2.secretbox.nonceLength = crypto_secretbox_NONCEBYTES;
      nacl2.secretbox.overheadLength = crypto_secretbox_BOXZEROBYTES;
      nacl2.scalarMult = function(n, p) {
        checkArrayTypes(n, p);
        if (n.length !== crypto_scalarmult_SCALARBYTES) throw new Error("bad n size");
        if (p.length !== crypto_scalarmult_BYTES) throw new Error("bad p size");
        var q = new Uint8Array(crypto_scalarmult_BYTES);
        crypto_scalarmult(q, n, p);
        return q;
      };
      nacl2.scalarMult.base = function(n) {
        checkArrayTypes(n);
        if (n.length !== crypto_scalarmult_SCALARBYTES) throw new Error("bad n size");
        var q = new Uint8Array(crypto_scalarmult_BYTES);
        crypto_scalarmult_base(q, n);
        return q;
      };
      nacl2.scalarMult.scalarLength = crypto_scalarmult_SCALARBYTES;
      nacl2.scalarMult.groupElementLength = crypto_scalarmult_BYTES;
      nacl2.box = function(msg, nonce, publicKey, secretKey) {
        var k = nacl2.box.before(publicKey, secretKey);
        return nacl2.secretbox(msg, nonce, k);
      };
      nacl2.box.before = function(publicKey, secretKey) {
        checkArrayTypes(publicKey, secretKey);
        checkBoxLengths(publicKey, secretKey);
        var k = new Uint8Array(crypto_box_BEFORENMBYTES);
        crypto_box_beforenm(k, publicKey, secretKey);
        return k;
      };
      nacl2.box.after = nacl2.secretbox;
      nacl2.box.open = function(msg, nonce, publicKey, secretKey) {
        var k = nacl2.box.before(publicKey, secretKey);
        return nacl2.secretbox.open(msg, nonce, k);
      };
      nacl2.box.open.after = nacl2.secretbox.open;
      nacl2.box.keyPair = function() {
        var pk = new Uint8Array(crypto_box_PUBLICKEYBYTES);
        var sk = new Uint8Array(crypto_box_SECRETKEYBYTES);
        crypto_box_keypair(pk, sk);
        return { publicKey: pk, secretKey: sk };
      };
      nacl2.box.keyPair.fromSecretKey = function(secretKey) {
        checkArrayTypes(secretKey);
        if (secretKey.length !== crypto_box_SECRETKEYBYTES)
          throw new Error("bad secret key size");
        var pk = new Uint8Array(crypto_box_PUBLICKEYBYTES);
        crypto_scalarmult_base(pk, secretKey);
        return { publicKey: pk, secretKey: new Uint8Array(secretKey) };
      };
      nacl2.box.publicKeyLength = crypto_box_PUBLICKEYBYTES;
      nacl2.box.secretKeyLength = crypto_box_SECRETKEYBYTES;
      nacl2.box.sharedKeyLength = crypto_box_BEFORENMBYTES;
      nacl2.box.nonceLength = crypto_box_NONCEBYTES;
      nacl2.box.overheadLength = nacl2.secretbox.overheadLength;
      nacl2.sign = function(msg, secretKey) {
        checkArrayTypes(msg, secretKey);
        if (secretKey.length !== crypto_sign_SECRETKEYBYTES)
          throw new Error("bad secret key size");
        var signedMsg = new Uint8Array(crypto_sign_BYTES + msg.length);
        crypto_sign(signedMsg, msg, msg.length, secretKey);
        return signedMsg;
      };
      nacl2.sign.open = function(signedMsg, publicKey) {
        checkArrayTypes(signedMsg, publicKey);
        if (publicKey.length !== crypto_sign_PUBLICKEYBYTES)
          throw new Error("bad public key size");
        var tmp = new Uint8Array(signedMsg.length);
        var mlen = crypto_sign_open(tmp, signedMsg, signedMsg.length, publicKey);
        if (mlen < 0) return null;
        var m = new Uint8Array(mlen);
        for (var i = 0; i < m.length; i++) m[i] = tmp[i];
        return m;
      };
      nacl2.sign.detached = function(msg, secretKey) {
        var signedMsg = nacl2.sign(msg, secretKey);
        var sig = new Uint8Array(crypto_sign_BYTES);
        for (var i = 0; i < sig.length; i++) sig[i] = signedMsg[i];
        return sig;
      };
      nacl2.sign.detached.verify = function(msg, sig, publicKey) {
        checkArrayTypes(msg, sig, publicKey);
        if (sig.length !== crypto_sign_BYTES)
          throw new Error("bad signature size");
        if (publicKey.length !== crypto_sign_PUBLICKEYBYTES)
          throw new Error("bad public key size");
        var sm = new Uint8Array(crypto_sign_BYTES + msg.length);
        var m = new Uint8Array(crypto_sign_BYTES + msg.length);
        var i;
        for (i = 0; i < crypto_sign_BYTES; i++) sm[i] = sig[i];
        for (i = 0; i < msg.length; i++) sm[i + crypto_sign_BYTES] = msg[i];
        return crypto_sign_open(m, sm, sm.length, publicKey) >= 0;
      };
      nacl2.sign.keyPair = function() {
        var pk = new Uint8Array(crypto_sign_PUBLICKEYBYTES);
        var sk = new Uint8Array(crypto_sign_SECRETKEYBYTES);
        crypto_sign_keypair(pk, sk);
        return { publicKey: pk, secretKey: sk };
      };
      nacl2.sign.keyPair.fromSecretKey = function(secretKey) {
        checkArrayTypes(secretKey);
        if (secretKey.length !== crypto_sign_SECRETKEYBYTES)
          throw new Error("bad secret key size");
        var pk = new Uint8Array(crypto_sign_PUBLICKEYBYTES);
        for (var i = 0; i < pk.length; i++) pk[i] = secretKey[32 + i];
        return { publicKey: pk, secretKey: new Uint8Array(secretKey) };
      };
      nacl2.sign.keyPair.fromSeed = function(seed) {
        checkArrayTypes(seed);
        if (seed.length !== crypto_sign_SEEDBYTES)
          throw new Error("bad seed size");
        var pk = new Uint8Array(crypto_sign_PUBLICKEYBYTES);
        var sk = new Uint8Array(crypto_sign_SECRETKEYBYTES);
        for (var i = 0; i < 32; i++) sk[i] = seed[i];
        crypto_sign_keypair(pk, sk, true);
        return { publicKey: pk, secretKey: sk };
      };
      nacl2.sign.publicKeyLength = crypto_sign_PUBLICKEYBYTES;
      nacl2.sign.secretKeyLength = crypto_sign_SECRETKEYBYTES;
      nacl2.sign.seedLength = crypto_sign_SEEDBYTES;
      nacl2.sign.signatureLength = crypto_sign_BYTES;
      nacl2.hash = function(msg) {
        checkArrayTypes(msg);
        var h = new Uint8Array(crypto_hash_BYTES);
        crypto_hash(h, msg, msg.length);
        return h;
      };
      nacl2.hash.hashLength = crypto_hash_BYTES;
      nacl2.verify = function(x, y) {
        checkArrayTypes(x, y);
        if (x.length === 0 || y.length === 0) return false;
        if (x.length !== y.length) return false;
        return vn(x, 0, y, 0, x.length) === 0 ? true : false;
      };
      nacl2.setPRNG = function(fn) {
        randombytes = fn;
      };
      (function() {
        var crypto = typeof self !== "undefined" ? self.crypto || self.msCrypto : null;
        if (crypto && crypto.getRandomValues) {
          var QUOTA = 65536;
          nacl2.setPRNG(function(x, n) {
            var i, v = new Uint8Array(n);
            for (i = 0; i < n; i += QUOTA) {
              crypto.getRandomValues(v.subarray(i, i + Math.min(n - i, QUOTA)));
            }
            for (i = 0; i < n; i++) x[i] = v[i];
            cleanup(v);
          });
        } else if (typeof __require !== "undefined") {
          crypto = __require("crypto");
          if (crypto && crypto.randomBytes) {
            nacl2.setPRNG(function(x, n) {
              var i, v = crypto.randomBytes(n);
              for (i = 0; i < n; i++) x[i] = v[i];
              cleanup(v);
            });
          }
        }
      })();
    })(typeof module !== "undefined" && module.exports ? module.exports : self.nacl = self.nacl || {});
  }
});

// node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "node_modules/ws/lib/constants.js"(exports, module) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module.exports = {
      BINARY_TYPES,
      CLOSE_TIMEOUT: 3e4,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: /* @__PURE__ */ Symbol("kIsForOnEventAttribute"),
      kListener: /* @__PURE__ */ Symbol("kListener"),
      kStatusCode: /* @__PURE__ */ Symbol("status-code"),
      kWebSocket: /* @__PURE__ */ Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "node_modules/ws/lib/buffer-util.js"(exports, module) {
    "use strict";
    var { websocketMask, websocketUnmask } = __require("http");
    var {
      types: { isAnyArrayBuffer }
    } = __require("util");
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function concatSlow(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) {
        const buf = list[0];
        if (buf.length === buf.buffer.byteLength) return buf;
        const target2 = Buffer.allocUnsafeSlow(buf.length);
        target2.set(buf);
        return target2;
      }
      const target = Buffer.allocUnsafeSlow(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (isAnyArrayBuffer(data)) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module.exports = {
      concat,
      concatSlow,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (websocketMask) {
      module.exports.mask = function(source, mask, output, offset, length) {
        if (length < 24) _mask(source, mask, output, offset, length);
        else websocketMask(source, mask, output, offset, length);
      };
      module.exports.unmask = function(buffer, mask) {
        if (buffer.length < 24) _unmask(buffer, mask);
        else websocketUnmask(buffer, mask);
      };
    } else if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = __require("bufferutil");
        module.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "node_modules/ws/lib/limiter.js"(exports, module) {
    "use strict";
    var kDone = /* @__PURE__ */ Symbol("kDone");
    var kRun = /* @__PURE__ */ Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module.exports = Limiter;
  }
});

// node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "node_modules/ws/lib/permessage-deflate.js"(exports, module) {
    "use strict";
    var zlib = __require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode, NOOP } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = /* @__PURE__ */ Symbol("permessage-deflate");
    var kTotalLength = /* @__PURE__ */ Symbol("total-length");
    var kCallback = /* @__PURE__ */ Symbol("callback");
    var kBuffers = /* @__PURE__ */ Symbol("buffers");
    var windowBitsRegex = /^(?:[89]|1[0-5])$/;
    var zlibLimiter;
    var PerMessageDeflate2 = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {Boolean} [options.isServer=false] Create the instance in either
       *     server or client mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       */
      constructor(options) {
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._maxPayload = this._options.maxPayload | 0;
        this._isServer = !!this._options.isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && (typeof params.client_max_window_bits === "number" ? opts.clientMaxWindowBits > params.client_max_window_bits : !params.client_max_window_bits)) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        if (response.length > 1) {
          throw new Error("Multiple extension negotiation responses");
        }
        const params = response[0];
        if (!params.client_no_context_takeover) {
          if (this._options.clientNoContextTakeover) {
            params.client_no_context_takeover = true;
          }
        } else if (this._options.clientNoContextTakeover === false) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (this._options.serverNoContextTakeover && !params.server_no_context_takeover) {
          throw new Error('Missing parameter "server_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        if (typeof this._options.serverMaxWindowBits === "number" && (!params.server_max_window_bits || params.server_max_window_bits > this._options.serverMaxWindowBits)) {
          throw new Error('Missing or invalid parameter "server_max_window_bits"');
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key) => {
            let value = params[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                if (!windowBitsRegex.test(value)) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = +value;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              if (!windowBitsRegex.test(value)) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = +value;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result2) => {
            done();
            callback(err, result2);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result2) => {
            done();
            callback(err, result2);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          if (!this._inflate) {
            return;
          }
          const concat = fin ? bufferUtil.concat : bufferUtil.concatSlow;
          const data2 = concat(this._inflate[kBuffers], this._inflate[kTotalLength]);
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module.exports = PerMessageDeflate2;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this.removeListener("data", inflateOnData);
      this.removeListener("error", inflateOnError);
      this.on("error", NOOP);
      this.close();
      this[kPerMessageDeflate]._inflate = null;
      const err = new RangeError("Max payload size exceeded");
      err.code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      err[kStatusCode] = 1009;
      this[kCallback](err);
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "node_modules/ws/lib/validation.js"(exports, module) {
    "use strict";
    var { isUtf8 } = __require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = __require("utf-8-validate");
        module.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "node_modules/ws/lib/receiver.js"(exports, module) {
    "use strict";
    var { Writable } = __require("stream");
    var PerMessageDeflate2 = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxBufferedChunks = options.maxBufferedChunks | 0;
        this._maxFragments = options.maxFragments | 0;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._headIndex = 0;
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._numFragments = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._errored || this._opcode === 8 && this._state === GET_INFO) {
          cb();
          return;
        }
        if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
          cb(
            this.createError(
              RangeError,
              "Too many buffered chunks",
              false,
              1008,
              "WS_ERR_TOO_MANY_BUFFERED_PARTS"
            )
          );
          return;
        }
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        const head = this._buffers[this._headIndex];
        if (n === head.length) {
          this._headIndex++;
          if (!this._fin && !this._compressed && this._state === GET_DATA && head.length !== head.buffer.byteLength) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(head);
            return dst2;
          }
          return head;
        }
        if (n < head.length) {
          this._buffers[this._headIndex] = new FastBuffer(
            head.buffer,
            head.byteOffset + n,
            head.length - n
          );
          if (!this._fin && !this._compressed && this._state === GET_DATA) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(new Uint8Array(head.buffer, head.byteOffset, n));
            return dst2;
          }
          return new FastBuffer(head.buffer, head.byteOffset, n);
        }
        let dst;
        if (!this._fin && !this._compressed && this._state === GET_DATA) {
          dst = Buffer.allocUnsafeSlow(n);
        } else {
          dst = Buffer.allocUnsafe(n);
        }
        do {
          const buf = this._buffers[this._headIndex];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(buf, offset);
            this._headIndex++;
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[this._headIndex] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Flushes already consumed buffers.
       *
       * @private
       */
      flushConsumedBuffers() {
        if (this._headIndex === 0) return;
        this._buffers.splice(0, this._headIndex);
        this._headIndex = 0;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this.flushConsumedBuffers();
              this._loop = false;
              return;
          }
        } while (this._loop);
        this.flushConsumedBuffers();
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        let buf = this._buffers[this._headIndex];
        if (buf.length > 2) {
          this._bufferedBytes -= 2;
          this._buffers[this._headIndex] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + 2,
            buf.length - 2
          );
        } else {
          buf = this.consume(2);
        }
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate2.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        this._mask = void 0;
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
          const error = this.createError(
            RangeError,
            "Too many message fragments",
            false,
            1008,
            "WS_ERR_TOO_MANY_BUFFERED_PARTS"
          );
          cb(error);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._numFragments = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module.exports = Receiver2;
  }
});

// node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "node_modules/ws/lib/sender.js"(exports, module) {
    "use strict";
    var { Duplex } = __require("stream");
    var { randomFillSync } = __require("crypto");
    var {
      types: { isUint8Array }
    } = __require("util");
    var PerMessageDeflate2 = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = /* @__PURE__ */ Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) {
          return dataLength ? [target, data] : [target];
        }
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (!dataLength) return [target];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else if (isUint8Array(data)) {
            buf.set(data, 2);
          } else {
            throw new TypeError("Second argument must be a string or a Uint8Array");
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "node_modules/ws/lib/event-target.js"(exports, module) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = /* @__PURE__ */ Symbol("kCode");
    var kData = /* @__PURE__ */ Symbol("kData");
    var kError = /* @__PURE__ */ Symbol("kError");
    var kMessage = /* @__PURE__ */ Symbol("kMessage");
    var kReason = /* @__PURE__ */ Symbol("kReason");
    var kTarget = /* @__PURE__ */ Symbol("kTarget");
    var kType = /* @__PURE__ */ Symbol("kType");
    var kWasClean = /* @__PURE__ */ Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "node_modules/ws/lib/extension.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function push(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start, end);
            if (code === 44) {
              push(offers, name, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push(params, header.slice(start, end), true);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push(params, paramName, value);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start, end);
      if (extensionName === void 0) {
        push(offers, token, params);
      } else {
        if (paramName === void 0) {
          push(params, token, true);
        } else if (mustUnescape) {
          push(params, paramName, token.replace(/\\/g, ""));
        } else {
          push(params, paramName, token);
        }
        push(offers, extensionName, params);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension2) => {
        let configurations = extensions[extension2];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension2].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module.exports = { format, parse };
  }
});

// node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "node_modules/ws/lib/websocket.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var https2 = __require("https");
    var http2 = __require("http");
    var net = __require("net");
    var querystring = __require("querystring");
    var tls = __require("tls");
    var { randomBytes: randomBytes2, createHash: createHash5 } = __require("crypto");
    var { Duplex, Readable } = __require("stream");
    var { URL: URL2 } = __require("url");
    var PerMessageDeflate2 = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      CLOSE_TIMEOUT,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var kAborted = /* @__PURE__ */ Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            if (!options || options.protocols === void 0) {
              protocols = [];
            } else if (Array.isArray(options.protocols)) {
              protocols = options.protocols;
            } else {
              protocols = [options.protocols];
            }
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              if (options.protocols === void 0) {
                protocols = [];
              } else if (Array.isArray(options.protocols)) {
                protocols = options.protocols;
              } else {
                protocols = [options.protocols];
              }
            } else {
              protocols = [protocols];
            }
          }
          options = initAsClient(this, address, protocols, options);
        } else {
          this._isServer = true;
        }
        if (options.autoPong) {
          this._autoPong = true;
          this._autoPongComplete = () => autoPongComplete(this);
          this._pendingAutoPongs = 0;
          this._maxPendingAutoPongs = options.maxPendingAutoPongs | 0;
        }
        this._closeTimeout = options.closeTimeout;
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxBufferedChunks: options.maxBufferedChunks,
          maxFragments: options.maxFragments,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate2.extensionName]) {
          this._extensions[PerMessageDeflate2.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        this._readyState = _WebSocket.CLOSING;
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate2.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module.exports = WebSocket2;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        closeTimeout: CLOSE_TIMEOUT,
        protocolVersion: protocolVersions[1],
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        maxPendingAutoPongs: 60,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        protocols: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL2) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL2(address);
        } catch {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
        parsedUrl = new URL2(parsedUrl);
        parsedUrl.protocol = parsedUrl.protocol === "http:" ? "ws:" : "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes2(16).toString("base64");
      const request = isSecure ? https2.request : http2.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate2({
          ...opts.perMessageDeflate,
          isServer: false,
          maxPayload: opts.maxPayload
        });
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate2.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        const username = querystring.unescape(parsedUrl.username);
        const password = querystring.unescape(parsedUrl.password);
        opts.auth = `${username}:${password}`;
      }
      if (isIpcUrl) {
        const i = opts.path.indexOf(":");
        if (i === -1) {
          opts.socketPath = opts.path;
          opts.path = "";
        } else {
          opts.socketPath = opts.path.slice(0, i);
          opts.path = opts.path.slice(i + 1);
        }
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        try {
          req = websocket._req = request(opts);
        } catch (err) {
          if (websocket._redirects === 0) throw err;
          emitErrorAndClose(websocket, err);
          return;
        }
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("information", (info) => {
        if (req[kAborted]) return;
        abortHandshake(
          websocket,
          req,
          `Unexpected server response: ${info.statusCode}`
        );
      });
      req.on("response", (res) => {
        if (req[kAborted]) return;
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        if (req[kAborted]) return;
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest = createHash5("sha1").update(key + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate2.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate2.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxBufferedChunks: opts.maxBufferedChunks,
          maxFragments: opts.maxFragments,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
      return opts;
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeCode = code;
      if (reason.length === 0) {
        websocket._closeMessage = EMPTY_BUFFER;
      } else {
        websocket._closeMessage = Buffer.allocUnsafeSlow(reason.length);
        websocket._closeMessage.set(reason);
      }
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong && websocket.readyState === WebSocket2.OPEN) {
        if (websocket._maxPendingAutoPongs > 0 && websocket._pendingAutoPongs >= websocket._maxPendingAutoPongs) {
          websocket.terminate();
        } else {
          websocket._pendingAutoPongs++;
          websocket.pong(data, !this._isServer, websocket._autoPongComplete);
        }
      }
      websocket.emit("ping", data);
    }
    function autoPongComplete(websocket) {
      websocket._pendingAutoPongs--;
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        websocket._closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
        const chunk = this.read(this._readableState.length);
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "node_modules/ws/lib/stream.js"(exports, module) {
    "use strict";
    var WebSocket2 = require_websocket();
    var { Duplex } = __require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module.exports = createWebSocketStream2;
  }
});

// node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "node_modules/ws/lib/subprotocol.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module.exports = { parse };
  }
});

// node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "node_modules/ws/lib/websocket-server.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var http2 = __require("http");
    var { Duplex } = __require("stream");
    var { createHash: createHash5 } = __require("crypto");
    var extension2 = require_extension();
    var PerMessageDeflate2 = require_permessage_deflate();
    var subprotocol2 = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Number} [options.closeTimeout=30000] Duration in milliseconds to
       *     wait for the closing handshake to finish after `websocket.close()` is
       *     called
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxBufferedChunks=262144] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=16384] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Number} [options.maxPendingAutoPongs=60] The maximum number of
       *     pending automatic pongs
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxBufferedChunks: 256 * 1024,
          maxFragments: 16 * 1024,
          maxPayload: 100 * 1024 * 1024,
          maxPendingAutoPongs: 60,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          closeTimeout: CLOSE_TIMEOUT,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http2.createServer((req, res) => {
            const body = http2.STATUS_CODES[426];
            res.writeHead(426, {
              Connection: "Upgrade",
              "Content-Length": body.length,
              "Content-Type": "text/plain",
              Upgrade: "websocket"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message, {
            Allow: "GET"
          });
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== "13" && version !== "8") {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol2.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate2({
            ...this.options.perMessageDeflate,
            isServer: true,
            maxPayload: this.options.maxPayload
          });
          try {
            const offers = extension2.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate2.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate2.extensionName]);
              extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === "8" ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest = createHash5("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate2.extensionName]) {
          const params = extensions[PerMessageDeflate2.extensionName].params;
          const value = extension2.format({
            [PerMessageDeflate2.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxBufferedChunks: this.options.maxBufferedChunks,
          maxFragments: this.options.maxFragments,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module.exports = WebSocketServer2;
    function addListeners(server, map) {
      for (const event of Object.keys(map)) server.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http2.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http2.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message, headers);
      }
    }
  }
});

// server/cli.mjs
import { spawnSync as spawnSync2 } from "node:child_process";
import {
  chmodSync as chmodSync2,
  existsSync as existsSync5,
  mkdirSync as mkdirSync2,
  readFileSync as readFileSync4,
  renameSync as renameSync2,
  writeFileSync as writeFileSync2
} from "node:fs";
import { homedir as homedir8 } from "node:os";
import { dirname as dirname4, join as join8 } from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// server/accessGate.mjs
import { execFile } from "node:child_process";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { isIP } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";

// server/messages.mjs
function normalizeLocale(value) {
  if (typeof value !== "string") return null;
  const lower = value.trim().toLowerCase();
  if (!lower) return null;
  if (lower === "ja" || lower.startsWith("ja-") || lower.startsWith("ja_")) return "ja";
  if (lower === "en" || lower.startsWith("en-") || lower.startsWith("en_")) return "en";
  return null;
}
function resolveLocale({ lang } = {}) {
  return normalizeLocale(lang) ?? "en";
}
var JA_MESSAGES = /* @__PURE__ */ new Map([
  ["Cannot read the bot-items.sqlite header", "bot-items.sqlite \u306E\u30D8\u30C3\u30C0\u30FC\u3092\u8AAD\u3081\u307E\u305B\u3093"],
  ["Request is too large", "\u30EA\u30AF\u30A8\u30B9\u30C8\u304C\u5927\u304D\u3059\u304E\u307E\u3059"],
  ["The request body is not valid JSON", "JSON \u5F62\u5F0F\u304C\u4E0D\u6B63\u3067\u3059"],
  ["Subscription not found. Turn notifications on again.", "\u8CFC\u8AAD\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3002\u3082\u3046\u4E00\u5EA6\u901A\u77E5\u3092\u30AA\u30F3\u306B\u3057\u3066\u304F\u3060\u3055\u3044"],
  ["The notification subscription expired. Turn notifications on again.", "\u901A\u77E5\u306E\u8CFC\u8AAD\u304C\u671F\u9650\u5207\u308C\u306B\u306A\u308A\u307E\u3057\u305F\u3002\u3082\u3046\u4E00\u5EA6\u30AA\u30F3\u306B\u3057\u3066\u304F\u3060\u3055\u3044"],
  ["Could not send the test notification", "\u30C6\u30B9\u30C8\u901A\u77E5\u3092\u9001\u308C\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Invalid request origin", "\u4E0D\u6B63\u306A\u9001\u4FE1\u5143\uFF08Origin\uFF09\u3067\u3059"],
  ["Content-Type must be application/json", "Content-Type \u306F application/json \u304C\u5FC5\u8981\u3067\u3059"],
  ["Could not load items from Orca", "Orca \u304B\u3089\u4E00\u89A7\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not prepare the notification key", "\u901A\u77E5\u9375\u3092\u6E96\u5099\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not save the notification subscription", "\u901A\u77E5\u3092\u767B\u9332\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not remove the notification subscription", "\u901A\u77E5\u306E\u89E3\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F"],
  ["Could not check the subscription status", "\u8CFC\u8AAD\u72B6\u614B\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["orcaBotId is missing", "orcaBotId \u304C\u4E0D\u8DB3\u3057\u3066\u3044\u307E\u3059"],
  ["Could not update the read state", "\u65E2\u8AAD\u72B6\u614B\u3092\u66F4\u65B0\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not save the Later state", "\u3042\u3068\u3067\u72B6\u614B\u3092\u4FDD\u5B58\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Up to 8 attachments at a time", "\u6DFB\u4ED8\u30D5\u30A1\u30A4\u30EB\u306F\u4E00\u5EA6\u306B8\u4EF6\u307E\u3067\u3067\u3059"],
  ["The reply is empty", "\u9001\u4FE1\u5185\u5BB9\u304C\u4E0D\u8DB3\u3057\u3066\u3044\u307E\u3059"],
  ["Could not send", "\u9001\u308C\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not load the chat list", "\u30C1\u30E3\u30C3\u30C8\u4E00\u89A7\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not start a new thread", "\u65B0\u3057\u3044\u30B9\u30EC\u30C3\u30C9\u3092\u958B\u59CB\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Invalid file name", "\u30D5\u30A1\u30A4\u30EB\u540D\u304C\u4E0D\u6B63\u3067\u3059"],
  ["Could not load the visual", "\u30D3\u30B8\u30E5\u30A2\u30EB\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["The audio data is empty", "\u97F3\u58F0\u30C7\u30FC\u30BF\u304C\u7A7A\u3067\u3059"],
  ["Could not transcribe the audio", "\u97F3\u58F0\u3092\u6587\u5B57\u8D77\u3053\u3057\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not close the subchat", "\u30B5\u30D6\u30C1\u30E3\u30C3\u30C8\u3092\u9589\u3058\u3089\u308C\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["The message is empty", "\u30E1\u30C3\u30BB\u30FC\u30B8\u304C\u7A7A\u3067\u3059"],
  ["Could not send the message", "\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u9001\u4FE1\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not load the thread", "\u30B9\u30EC\u30C3\u30C9\u5185\u5BB9\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not load usage", "\u5229\u7528\u91CF\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["The pairing file is incomplete", "\u30DA\u30A2\u30EA\u30F3\u30B0\u8A2D\u5B9A\u30D5\u30A1\u30A4\u30EB\u304C\u4E0D\u5B8C\u5168\u3067\u3059"],
  ["Not connected to Orca", "Orca \u3068\u3064\u306A\u304C\u3063\u3066\u3044\u307E\u305B\u3093"],
  ["The Orca WebSocket connection timed out", "Orca WebSocket \u63A5\u7D9A\u304C\u30BF\u30A4\u30E0\u30A2\u30A6\u30C8\u3057\u307E\u3057\u305F"],
  ["Orca did not return e2ee_ready", "e2ee_ready \u304C\u8FD4\u308A\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["The Orca E2EE handshake failed", "Orca E2EE \u30CF\u30F3\u30C9\u30B7\u30A7\u30A4\u30AF\u306B\u5931\u6557\u3057\u307E\u3057\u305F"],
  ["Orca did not return e2ee_authenticated", "e2ee_authenticated \u304C\u8FD4\u308A\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Orca rejected the pairing authentication", "Orca \u30DA\u30A2\u30EA\u30F3\u30B0\u8A8D\u8A3C\u304C\u62D2\u5426\u3055\u308C\u307E\u3057\u305F"],
  ["Could not load the bot list", "\u30DC\u30C3\u30C8\u4E00\u89A7\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not load the Needs You list from the bots", "\u5168\u30DC\u30C3\u30C8\u306E\u8FD4\u4E8B\u5F85\u3061\u4E00\u89A7\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not load the image", "\u753B\u50CF\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not send the reply to Orca", "Orca \u672C\u4F53\u3078\u8FD4\u4E8B\u3092\u9001\u308C\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not load the chat for this item", "\u9805\u76EE\u306E\u30C1\u30E3\u30C3\u30C8\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not load the chat history", "\u30C1\u30E3\u30C3\u30C8\u5C65\u6B74\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not load the attached image", "\u6DFB\u4ED8\u753B\u50CF\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not open the Home chat", "Home\u30C1\u30E3\u30C3\u30C8\u3092\u958B\u3051\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not create a new thread", "\u65B0\u3057\u3044\u30B9\u30EC\u30C3\u30C9\u3092\u4F5C\u6210\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["The audio data is empty or invalid", "\u97F3\u58F0\u30C7\u30FC\u30BF\u304C\u7A7A\u304B\u4E0D\u6B63\u3067\u3059"],
  ["Invalid audio sample rate", "\u97F3\u58F0\u306E\u30B5\u30F3\u30D7\u30EA\u30F3\u30B0\u5468\u6CE2\u6570\u304C\u4E0D\u6B63\u3067\u3059"],
  ["Could not start speech recognition", "\u97F3\u58F0\u8A8D\u8B58\u3092\u958B\u59CB\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Could not send the audio data", "\u97F3\u58F0\u30C7\u30FC\u30BF\u306E\u9001\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F"],
  ["Could not transcribe the audio", "\u97F3\u58F0\u306E\u6587\u5B57\u8D77\u3053\u3057\u306B\u5931\u6557\u3057\u307E\u3057\u305F"],
  ["The reply was rejected", "\u9001\u4FE1\u304C\u62D2\u5426\u3055\u308C\u307E\u3057\u305F"],
  ["No queued message specified", "\u9001\u4FE1\u5F85\u3061\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u304C\u6307\u5B9A\u3055\u308C\u3066\u3044\u307E\u305B\u3093"],
  ["Could not send the queued message", "\u9001\u4FE1\u5F85\u3061\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u9001\u4FE1\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["No local Orca connection for speech recognition was found", "\u97F3\u58F0\u8A8D\u8B58\u7528\u306E\u30ED\u30FC\u30AB\u30EB Orca \u63A5\u7D9A\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093"],
  ["Could not load Orca usage", "Orca \u306E\u5229\u7528\u91CF\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Invalid base64url value", "\u4E0D\u6B63\u306A base64url \u5024\u3067\u3059"],
  ["Not a P-256 key", "P-256 \u9375\u3067\u306F\u3042\u308A\u307E\u305B\u3093"],
  ["Invalid P-256 public key length", "P-256 \u516C\u958B\u9375\u306E\u9577\u3055\u304C\u4E0D\u6B63\u3067\u3059"],
  ["Invalid VAPID private key format", "VAPID \u79D8\u5BC6\u9375\u306E\u5F62\u5F0F\u304C\u4E0D\u6B63\u3067\u3059"],
  ["VAPID private key is not a P-256 key", "VAPID \u79D8\u5BC6\u9375\u304C P-256 \u3067\u306F\u3042\u308A\u307E\u305B\u3093"],
  ["Invalid VAPID parameters", "VAPID \u30D1\u30E9\u30E1\u30FC\u30BF\u304C\u4E0D\u6B63\u3067\u3059"],
  ["Invalid notification endpoint", "\u901A\u77E5\u30A8\u30F3\u30C9\u30DD\u30A4\u30F3\u30C8\u304C\u4E0D\u6B63\u3067\u3059"],
  ["Invalid notification endpoint protocol", "\u901A\u77E5\u30A8\u30F3\u30C9\u30DD\u30A4\u30F3\u30C8\u306E\u30D7\u30ED\u30C8\u30B3\u30EB\u304C\u4E0D\u6B63\u3067\u3059"],
  ["A port cannot be specified for the notification endpoint", "\u901A\u77E5\u30A8\u30F3\u30C9\u30DD\u30A4\u30F3\u30C8\u306E\u30DD\u30FC\u30C8\u6307\u5B9A\u306F\u8A31\u53EF\u3055\u308C\u3066\u3044\u307E\u305B\u3093"],
  ["Notification host is not allowed", "\u8A31\u53EF\u3055\u308C\u3066\u3044\u306A\u3044\u901A\u77E5\u914D\u4FE1\u30DB\u30B9\u30C8\u3067\u3059"],
  ["Invalid p256dh public key length", "p256dh \u516C\u958B\u9375\u306E\u9577\u3055\u304C\u4E0D\u6B63\u3067\u3059"],
  ["The p256dh public key is not a point on the curve", "p256dh \u516C\u958B\u9375\u304C\u6955\u5186\u66F2\u7DDA\u4E0A\u306E\u70B9\u3067\u306F\u3042\u308A\u307E\u305B\u3093"],
  ["Invalid subscription data", "\u8CFC\u8AAD\u30C7\u30FC\u30BF\u304C\u4E0D\u6B63\u3067\u3059"],
  ["Subscription keys are missing", "\u8CFC\u8AAD\u9375\u304C\u4E0D\u8DB3\u3057\u3066\u3044\u307E\u3059"],
  ["Invalid auth key length", "auth \u9375\u306E\u9577\u3055\u304C\u4E0D\u6B63\u3067\u3059"],
  ["Invalid encryption parameter length", "\u6697\u53F7\u5316\u30D1\u30E9\u30E1\u30FC\u30BF\u306E\u9577\u3055\u304C\u4E0D\u6B63\u3067\u3059"],
  ["This item has already been answered", "\u3053\u306E\u9805\u76EE\u306F\u3059\u3067\u306B\u56DE\u7B54\u6E08\u307F\u3067\u3059"],
  ["Thread not found", "\u30B9\u30EC\u30C3\u30C9\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Queued message not found", "\u9001\u4FE1\u5F85\u3061\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Bot not found", "\u30DC\u30C3\u30C8\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3067\u3057\u305F"],
  ["Visuals are not loaded in demo mode", "\u30C7\u30E2\u30E2\u30FC\u30C9\u3067\u306F\u30D3\u30B8\u30E5\u30A2\u30EB\u3092\u8AAD\u307F\u8FBC\u307F\u307E\u305B\u3093"],
  ["Attachments are not loaded in demo mode", "\u30C7\u30E2\u30E2\u30FC\u30C9\u3067\u306F\u6DFB\u4ED8\u30D5\u30A1\u30A4\u30EB\u3092\u8AAD\u307F\u8FBC\u307F\u307E\u305B\u3093"],
  ["Test notifications are not sent in demo mode", "\u30C7\u30E2\u30E2\u30FC\u30C9\u3067\u306F\u30C6\u30B9\u30C8\u901A\u77E5\u3092\u9001\u308A\u307E\u305B\u3093"],
  ["The access config is not valid JSON", "\u7AEF\u672B\u30A2\u30AF\u30BB\u30B9\u306E\u8A2D\u5B9A\u304C JSON \u3068\u3057\u3066\u8AAD\u3081\u307E\u305B\u3093"],
  ["The access config must be a JSON object", "\u7AEF\u672B\u30A2\u30AF\u30BB\u30B9\u306E\u8A2D\u5B9A\u306F JSON \u306E\u30AA\u30D6\u30B8\u30A7\u30AF\u30C8\u306B\u3057\u3066\u304F\u3060\u3055\u3044"],
  ["Invalid ownerLogin", "ownerLogin \u304C\u4E0D\u6B63\u3067\u3059"]
]);
var JA_PATTERNS = [
  [/^The Orca database format changed \(user_version=(\d+), expected (\d+)\)\. Stopped for safety\.$/, (m) => `Orca \u306E DB \u5F62\u5F0F\u304C\u5909\u308F\u308A\u307E\u3057\u305F\uFF08user_version=${m[1]}\u3001\u60F3\u5B9A=${m[2]}\uFF09\u3002\u5B89\u5168\u306E\u305F\u3081\u505C\u6B62\u3057\u3066\u3044\u307E\u3059\u3002`],
  [/^(.+) timed out$/, (m) => `${m[1]} \u304C\u30BF\u30A4\u30E0\u30A2\u30A6\u30C8\u3057\u307E\u3057\u305F`],
  [/^(.+) is empty$/, (m) => `${m[1]} \u306E\u4E2D\u8EAB\u304C\u7A7A\u3067\u3059`],
  [/^Could not read (.+)$/, (m) => `${m[1]} \u3092\u8AAD\u307F\u53D6\u308C\u307E\u305B\u3093\u3067\u3057\u305F`],
  [/^(.+) is larger than 20 MB and cannot be sent$/, (m) => `${m[1]} \u306F 20MB \u3092\u8D85\u3048\u3066\u3044\u308B\u305F\u3081\u9001\u4FE1\u3067\u304D\u307E\u305B\u3093`],
  [/^Could not start uploading (.+)$/, (m) => `${m[1]} \u306E\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u958B\u59CB\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F`],
  [/^Transferring (.+) failed$/, (m) => `${m[1]} \u306E\u8EE2\u9001\u4E2D\u306B\u5931\u6557\u3057\u307E\u3057\u305F`],
  [/^Saving (.+) failed$/, (m) => `${m[1]} \u306E\u4FDD\u5B58\u306B\u5931\u6557\u3057\u307E\u3057\u305F`],
  [/^Target host not found \((.+)\)$/, (m) => `\u5BFE\u8C61\u30DB\u30B9\u30C8\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093 (${m[1] === "unknown" ? "\u4E0D\u660E" : m[1]})`],
  [/^(.+) must be an array$/, (m) => `${m[1]} \u306E\u914D\u5217\u304C\u5FC5\u8981\u3067\u3059`],
  [/^(.+) contains an invalid device name$/, (m) => `${m[1]} \u306E\u7AEF\u672B\u540D\u304C\u4E0D\u6B63\u3067\u3059`]
];
function localizeServerError(locale, message) {
  if (locale !== "ja" || typeof message !== "string") return message;
  const exact = JA_MESSAGES.get(message);
  if (exact) return exact;
  for (const [pattern, format] of JA_PATTERNS) {
    const match = message.match(pattern);
    if (match) return format(match);
  }
  return message;
}
function replyWaitingTitle(locale, botName) {
  return locale === "ja" ? `${botName} \u304B\u3089\u8FD4\u4E8B\u5F85\u3061` : `${botName} is waiting for your reply`;
}
function testNotificationTexts(locale) {
  return locale === "ja" ? {
    title: "Orca Bot Chat \u2014 \u30C6\u30B9\u30C8\u901A\u77E5",
    body: "\u901A\u77E5\u306F\u6B63\u5E38\u3067\u3059\u3002\u30DC\u30C3\u30C8\u304B\u3089\u65B0\u3057\u3044\u8CEA\u554F\u304C\u5C4A\u304F\u3068\u3053\u3053\u306B\u304A\u77E5\u3089\u305B\u3057\u307E\u3059"
  } : {
    title: "Orca Bot Chat \u2014 Test notification",
    body: "Notifications work. You will be notified here when a bot has a new question."
  };
}
function deniedPageTexts(locale) {
  if (locale === "ja") {
    return {
      lang: "ja",
      title: "\u958B\u3051\u307E\u305B\u3093",
      deviceLabel: "\u7AEF\u672B",
      ask: (name) => name ? `\u7BA1\u7406\u8005\u306B\u300C${name}\u3092\u8A31\u53EF\u3057\u3066\u300D\u3068\u4F1D\u3048\u308B\u3068\u3001\u958B\u3051\u308B\u3088\u3046\u306B\u306A\u308A\u307E\u3059` : "\u7BA1\u7406\u8005\u306B\u300C\u3053\u306E\u7AEF\u672B\u3092\u8A31\u53EF\u3057\u3066\u300D\u3068\u4F1D\u3048\u308B\u3068\u3001\u958B\u3051\u308B\u3088\u3046\u306B\u306A\u308A\u307E\u3059"
    };
  }
  return {
    lang: "en",
    title: "Access denied",
    deviceLabel: "Device",
    ask: (name) => name ? `Ask the administrator to approve "${name}" to open this page.` : "Ask the administrator to approve this device to open this page."
  };
}
var DEMO_JA_MESSAGES = /* @__PURE__ */ new Map([
  ["1 lighthouse and a cafe, about 3 km", "\u706F\u53F01\u57FA\u3068\u30AB\u30D5\u30A7\u30FB\u7D043km"],
  ["3 lighthouses on foot, about 9 km", "\u706F\u53F03\u57FA\u3092\u6B69\u304F\u30FB\u7D049km"],
  ["A good lead. The harbor office opens at 7:00 sharp, so the letter may have been mailed just before.\n\n- Someone on a morning walk\n- A delivery driver for the nearby bakery\n- The pier cleaning crew\n\nTomorrow morning, let us watch the front of the harbor office for ten minutes from 7:00.", "\u3044\u3044\u624B\u304C\u304B\u308A\u3002\u6E2F\u5C40\u306F7\u6642\u3061\u3087\u3046\u3069\u306B\u958B\u304F\u304B\u3089\u3001\u305D\u306E\u5C11\u3057\u524D\u306B\u5DEE\u3057\u51FA\u3055\u308C\u305F\u53EF\u80FD\u6027\u304C\u3042\u308B\u3002\n\n- \u671D\u306E\u6563\u6B69\u306E\u4EBA\n- \u8FD1\u304F\u306E\u30D1\u30F3\u5C4B\u3078\u914D\u9054\u3059\u308B\u4EBA\n- \u57E0\u982D\u306E\u6E05\u6383\u30B9\u30BF\u30C3\u30D5\n\n\u660E\u65E5\u306E\u671D\u306F\u3001\u6E2F\u5C40\u306E\u524D\u30677\u6642\u304B\u308910\u5206\u3060\u3051\u69D8\u5B50\u3092\u898B\u3066\u307F\u3088\u3046\u3002"],
  ["A lemon shape shows in the light", "\u5149\u306B\u5F53\u3066\u308B\u3068\u30EC\u30E2\u30F3\u306E\u5F62\u304C\u898B\u3048\u308B"],
  ["A letter with no sender: where do you look first?", "\u5DEE\u51FA\u4EBA\u4E0D\u660E\u306E\u624B\u7D19\u3001\u6700\u521D\u306B\u3069\u3053\u3092\u8ABF\u3079\u308B\uFF1F"],
  ["A tiny boat mark on the harbor postmark", "\u6E2F\u5C40\u306E\u6D88\u5370\u306B\u5C0F\u3055\u306A\u8239\u306E\u30DE\u30FC\u30AF"],
  ["A water tower on the east side blocks the view briefly at moonrise. Laying the mat **along the southeast railing** looks best.\n\n- Use only red lights\n- It gets windy, so weigh down the paper cups\n- Bring one extension cord for power", "\u6771\u5074\u306B\u7D66\u6C34\u5854\u304C\u3042\u3063\u3066\u3001\u6708\u306E\u51FA\u306E\u6642\u9593\u3060\u3051\u5C11\u3057\u898B\u3048\u306A\u304F\u306A\u308B\u3002**\u5357\u6771\u306E\u624B\u3059\u308A\u6CBF\u3044**\u306B\u30B7\u30FC\u30C8\u3092\u6577\u304F\u306E\u304C\u3088\u3055\u305D\u3046\u3002\n\n- \u7167\u660E\u306F\u8D64\u3044\u30E9\u30A4\u30C8\u3060\u3051\u306B\u3059\u308B\n- \u98A8\u304C\u5F37\u3044\u306E\u3067\u7D19\u30B3\u30C3\u30D7\u306B\u91CD\u3057\u3092\u7F6E\u304F\n- \u96FB\u6E90\u306F\u5EF6\u9577\u30B3\u30FC\u30C9\u30921\u672C\u7528\u610F"],
  ["Add sunscreen too", "\u65E5\u713C\u3051\u6B62\u3081\u3082\u5165\u308C\u3066"],
  ["Add what I need in case it rains", "\u96E8\u306E\u65E5\u3067\u3082\u56DE\u308C\u308B\u3088\u3046\u306B\u3001\u6301\u3061\u7269\u3092\u8DB3\u3057\u3066"],
  ["All three arriving at almost the same time is interesting. Someone may walk near the harbor around 7:00.\n\n| Day | Arrived | Postmark | Watermark |\n| --- | --- | --- | --- |\n| Monday | 7:12 | Harbor | Lemon |\n| Tuesday | 7:09 | Harbor | Lemon |\n| Wednesday | 7:11 | Harbor | Lemon |\n\n**Next, let us zoom in on the boat mark on the postmark.** I remember seeing the same paper at the old harbor shop.", "\u4E09\u901A\u306E\u6642\u523B\u304C\u307B\u307C\u540C\u3058\u306A\u306E\u304C\u6C17\u306B\u306A\u308B\u306D\u30027\u6642\u53F0\u306B\u6E2F\u306E\u3042\u305F\u308A\u3092\u6B69\u304F\u4EBA\u304C\u3044\u308B\u306E\u304B\u3082\u3057\u308C\u306A\u3044\u3002\n\n| \u65E5\u4ED8 | \u5230\u7740 | \u6D88\u5370 | \u4FBF\u7B8B\u306E\u900F\u304B\u3057 |\n| --- | --- | --- | --- |\n| \u6708\u66DC | 7:12 | \u6E2F\u5C40 | \u30EC\u30E2\u30F3 |\n| \u706B\u66DC | 7:09 | \u6E2F\u5C40 | \u30EC\u30E2\u30F3 |\n| \u6C34\u66DC | 7:11 | \u6E2F\u5C40 | \u30EC\u30E2\u30F3 |\n\n**\u6B21\u306F\u6D88\u5370\u306E\u8239\u306E\u30DE\u30FC\u30AF\u3092\u62E1\u5927\u3057\u3066\u307F\u3088\u3046\u3002** \u6E2F\u306E\u53E4\u3044\u58F2\u5E97\u3067\u3001\u540C\u3058\u4FBF\u7B8B\u3092\u898B\u305F\u8A18\u61B6\u304C\u3042\u308B\u3093\u3060\u3002"],
  ["All three postmarks are from the harbor office. The paper has the same lemon watermark.", "3\u901A\u306E\u6D88\u5370\u306F\u3069\u308C\u3082\u6E2F\u5C40\u3002\u4FBF\u7B8B\u306E\u900F\u304B\u3057\u306B\u540C\u3058\u30EC\u30E2\u30F3\u306E\u6A21\u69D8\u304C\u3042\u308B\u3002"],
  ["An unsigned letter arrives every morning. Where do you look first?", "\u6BCE\u671D\u5C4A\u304F\u5B9B\u540D\u306E\u306A\u3044\u624B\u7D19\u3001\u6700\u521D\u306B\u3069\u3053\u3092\u8ABF\u3079\u3088\u3046\uFF1F"],
  ["Any inns near the harbor that include breakfast?", "\u6E2F\u306E\u8FD1\u304F\u3067\u671D\u3054\u306F\u3093\u4ED8\u304D\u306E\u5BBF\u3001\u5019\u88DC\u3042\u308B\uFF1F"],
  ["Bake seven round cookies, then trim the edge into phases while they are still warm.\n\n1. Roll the cookie dough to 5 mm thick\n2. Cut seven rounds, 6 cm across\n3. 30 seconds after baking, use a round cutter to shape crescent through full moon\n4. Arrange them on a plate in waxing order\n\nTake the thinner edges out of the oven early to keep the color even.", "\u4E38\u3044\u751F\u5730\u30927\u679A\u713C\u3044\u3066\u3001\u713C\u304D\u4E0A\u304C\u308A\u306B\u578B\u3067\u6B20\u3051\u3055\u305B\u308B\u306E\u304C\u7C21\u5358\u3060\u3088\u3002\n\n1. \u30AF\u30C3\u30AD\u30FC\u751F\u5730\u3092\u539A\u30555mm\u306B\u4F38\u3070\u3059\n2. \u76F4\u5F846cm\u306E\u4E38\u30927\u679A\u629C\u304F\n3. \u713C\u304D\u4E0A\u304C\u308A30\u79D2\u5F8C\u306B\u3001\u5186\u5F62\u306E\u578B\u3067\u4E09\u65E5\u6708\u304B\u3089\u6E80\u6708\u307E\u3067\u6B20\u3051\u3092\u4F5C\u308B\n4. \u76BF\u306B\u6E80\u3061\u3066\u3044\u304F\u9806\u306B\u4E26\u3079\u308B\n\n\u7126\u3052\u3084\u3059\u3044\u7AEF\u306F\u30AA\u30FC\u30D6\u30F3\u304B\u3089\u65E9\u3081\u306B\u51FA\u3059\u3068\u8272\u304C\u304D\u308C\u3044\u306B\u51FA\u308B\u3088\u3002"],
  ["Can you narrow the weekend lighthouse tour to three walkable routes?", "\u9031\u672B\u306E\u706F\u53F0\u3081\u3050\u308A\u3001\u5F92\u6B69\u3067\u56DE\u308C\u308B\u30B3\u30FC\u30B9\u30923\u3064\u306B\u7D5E\u3063\u3066\u304F\u308C\u308B\uFF1F"],
  ["Compare arrival times with postmark positions", "\u5230\u7740\u6642\u523B\u306E\u3070\u3089\u3064\u304D\u3068\u6D88\u5370\u306E\u4F4D\u7F6E\u3092\u6BD4\u3079\u308B"],
  ["Compare the tide table with the bus schedule", "\u6F6E\u4F4D\u3068\u30D0\u30B9\u306E\u672C\u6570\u3092\u7167\u3089\u3057\u5408\u308F\u305B\u308B"],
  ["Compare with the building notes", "\u7BA1\u7406\u4EBA\u306E\u30E1\u30E2\u3068\u7A81\u304D\u5408\u308F\u305B\u308B"],
  ["Delivery time record", "\u5C4A\u3044\u305F\u6642\u523B\u306E\u8A18\u9332"],
  ["Delivery time record\uFF5CCompare with the building notes", "\u5C4A\u3044\u305F\u6642\u523B\u306E\u8A18\u9332\uFF5C\u7BA1\u7406\u4EBA\u306E\u30E1\u30E2\u3068\u7A81\u304D\u5408\u308F\u305B\u308B"],
  ["Do you know what the boat mark on the postmark means?", "\u6D88\u5370\u306E\u8239\u306E\u30DE\u30FC\u30AF\u3063\u3066\u3001\u4F55\u304B\u5206\u304B\u308B\uFF1F"],
  ["Done. Monday 7:12, Tuesday 7:09, Wednesday 7:11. All postmarked at the harbor office.", "\u8A18\u9332\u3057\u305F\u3088\u3002\u6708\u66DC\u306F7:12\u3001\u706B\u66DC\u306F7:09\u3001\u6C34\u66DC\u306F7:11\u3002\u6D88\u5370\u306F\u3069\u308C\u3082\u6E2F\u5C40\u3002"],
  ["Every morning around 7, an unsigned letter arrives in the mailbox. No sender name, just a short line and a small drawing inside.\n\nWith the three letters from Monday to Wednesday side by side, all arrived during the 7:00 hour and all carry the harbor postmark. Held to the light, the paper shows a faint lemon watermark.\n\nWhere do you want to look first?", "\u6BCE\u671D7\u6642\u53F0\u306B\u3001\u5B9B\u540D\u306E\u306A\u3044\u624B\u7D19\u304C\u30DD\u30B9\u30C8\u3078\u5C4A\u3044\u3066\u3044\u308B\u3002\u5DEE\u51FA\u4EBA\u306E\u540D\u524D\u306F\u306A\u304F\u3001\u5C01\u3092\u958B\u3051\u308B\u3068\u77ED\u3044\u4E00\u6587\u3068\u5C0F\u3055\u306A\u633F\u7D75\u3060\u3051\u3002\n\n\u6708\u66DC\u304B\u3089\u6C34\u66DC\u307E\u3067\u306E3\u901A\u3092\u4E26\u3079\u305F\u3068\u3053\u308D\u3001\u5C4A\u3044\u305F\u6642\u523B\u306F7\u6642\u53F0\u3067\u305D\u308D\u3044\u3001\u6D88\u5370\u306F\u3059\u3079\u3066\u6E2F\u5C40\u3060\u3063\u305F\u3002\u4FBF\u7B8B\u3092\u5149\u306B\u5F53\u3066\u308B\u3068\u3001\u3046\u3063\u3059\u3089\u3068\u30EC\u30E2\u30F3\u306E\u900F\u304B\u3057\u304C\u898B\u3048\u308B\u3002\n\n\u6B21\u306F\u3069\u3053\u304B\u3089\u78BA\u304B\u3081\u308B\u306E\u304C\u3088\u3055\u305D\u3046\uFF1F"],
  ["Ferry and morning market, about 5 km", "\u30D5\u30A7\u30EA\u30FC\u3068\u671D\u5E02\u30FB\u7D045km"],
  ["For the new moon, I came up with three star-themed snacks.", "\u65B0\u6708\u306B\u5408\u308F\u305B\u3066\u3001\u661F\u3092\u98DF\u3079\u308B\u304A\u3084\u3064\u30923\u3064\u8003\u3048\u305F\u3002"],
  ["Found a tiny boat mark on the postmark", "\u6D88\u5370\u306E\u5C0F\u3055\u306A\u8239\u30DE\u30FC\u30AF\u3092\u78BA\u8A8D"],
  ["Friday moonrise 19:42", "\u91D1\u66DC\u306E\u6708\u306E\u51FA 19:42"],
  ["Friday night is close to the new moon, and from the roof we can look for the Summer Triangle and preview Orion. Moonrise is at 19:42, so the sky is dark for a while before that.\n\nI want snacks that go with talking about the stars. The soda matches the night sky, and the cookies make a moon-phase ordering quiz.\n\nWhich theme should we go with?", "\u91D1\u66DC\u306E\u591C\u306F\u65B0\u6708\u306B\u8FD1\u304F\u3001\u5C4B\u4E0A\u304B\u3089\u590F\u306E\u5927\u4E09\u89D2\u3068\u30AA\u30EA\u30AA\u30F3\u5EA7\u306E\u4E88\u7FD2\u304C\u697D\u3057\u3081\u305D\u3046\u3002\u6708\u306E\u51FA\u306F19:42\u3067\u3001\u305D\u306E\u524D\u306B\u7A7A\u304C\u6697\u304F\u306A\u308B\u6642\u9593\u5E2F\u304C\u3042\u308B\u3002\n\n\u304A\u3084\u3064\u306F\u300C\u98DF\u3079\u306A\u304C\u3089\u661F\u306E\u8A71\u304C\u3067\u304D\u308B\u3082\u306E\u300D\u306B\u3057\u305F\u3044\u3002\u30BD\u30FC\u30C0\u306F\u8272\u304C\u591C\u7A7A\u306B\u8FD1\u304F\u3066\u3001\u30AF\u30C3\u30AD\u30FC\u306F\u6E80\u3061\u6B20\u3051\u306E\u4E26\u3079\u66FF\u3048\u30AF\u30A4\u30BA\u304C\u3067\u304D\u308B\u3002\n\n\u3069\u306E\u30C6\u30FC\u30DE\u3067\u9032\u3081\u3088\u3046\uFF1F"],
  ["Good. Let us line up the three letters you have and look for what they share. I would record the postmark, the paper, and the delivery time in that order.", "\u3044\u3044\u306D\u3002\u307E\u305A\u624B\u5143\u306B\u3042\u308B3\u901A\u3092\u4E26\u3079\u3066\u3001\u5171\u901A\u70B9\u3092\u63A2\u305D\u3046\u3002\u6D88\u5370\u30FB\u4FBF\u7B8B\u30FB\u5C4A\u3044\u305F\u6642\u523B\u306E\u9806\u306B\u8A18\u9332\u3059\u308B\u306E\u304C\u304A\u3059\u3059\u3081\u3002"],
  ["Got it. I will add it to the route notes and check the tide times and bus frequency again. Once we have the next candidates, let us compare distance and step count side by side.", "\u53D7\u3051\u53D6\u3063\u305F\u3088\u3002\u30EB\u30FC\u30C8\u30E1\u30E2\u306B\u8FFD\u8A18\u3057\u3066\u3001\u6F6E\u306E\u6642\u9593\u3068\u30D0\u30B9\u306E\u672C\u6570\u3092\u3082\u3046\u4E00\u5EA6\u898B\u76F4\u3057\u3066\u307F\u308B\u3002\u6B21\u306E\u5019\u88DC\u304C\u6C7A\u307E\u3063\u305F\u3089\u3001\u8DDD\u96E2\u3068\u968E\u6BB5\u306E\u6BB5\u6570\u3092\u4E26\u3079\u3066\u6BD4\u3079\u3088\u3046\u3002"],
  ["Harbor inn notes", "\u6E2F\u306E\u5BBF\u30E1\u30E2"],
  ["Harbor town route", "\u6E2F\u753A\u30EB\u30FC\u30C8"],
  ["Harbor town route\uFF5CFerry and morning market, about 5 km", "\u6E2F\u753A\u30EB\u30FC\u30C8\uFF5C\u30D5\u30A7\u30EA\u30FC\u3068\u671D\u5E02\u30FB\u7D045km"],
  ["Here are three routes compared. The cliff route has the best views, but the most stairs.\n\n| Route | Distance | Lighthouses | Return bus |\n| --- | --- | --- | --- |\n| North cliff | 9 km | 3 | 16:20 / 17:05 |\n| Harbor town | 5 km | 1 | 15:40 / 16:10 / 17:00 |\n| Relaxed half-day | 3 km | 1 | 14:30 / 16:00 |\n\n**The north cliff route is my pick.** If you reach the lighthouse in the morning, you have plenty of time for the return bus. Let me know which one you choose.", "3\u3064\u306E\u30EB\u30FC\u30C8\u3092\u6BD4\u3079\u305F\u3088\u3002\u65AD\u5D16\u30EB\u30FC\u30C8\u306F\u666F\u8272\u304C\u6700\u9AD8\u3060\u3051\u3069\u3001\u968E\u6BB5\u304C\u3044\u3061\u3070\u3093\u591A\u3044\u3002\n\n| \u30EB\u30FC\u30C8 | \u8DDD\u96E2 | \u706F\u53F0 | \u5E30\u308A\u306E\u30D0\u30B9 |\n| --- | --- | --- | --- |\n| \u5317\u306E\u65AD\u5D16 | 9 km | 3\u57FA | 16:20 / 17:05 |\n| \u6E2F\u753A | 5 km | 1\u57FA | 15:40 / 16:10 / 17:00 |\n| \u306E\u3093\u3073\u308A\u534A\u65E5 | 3 km | 1\u57FA | 14:30 / 16:00 |\n\n**\u304A\u3059\u3059\u3081\u306F\u5317\u306E\u65AD\u5D16\u30EB\u30FC\u30C8\u3002** \u671D\u306E\u3046\u3061\u306B\u706F\u53F0\u3078\u7740\u3051\u3070\u3001\u5E30\u308A\u306E\u30D0\u30B9\u307E\u3067\u4F59\u88D5\u304C\u3042\u308B\u3002\u3069\u308C\u306B\u3059\u308B\u304B\u6C7A\u307E\u3063\u305F\u3089\u6559\u3048\u3066\u3002"],
  ["How do I make the moon phase cookie shapes?", "\u6708\u306E\u6E80\u3061\u6B20\u3051\u30AF\u30C3\u30AD\u30FC\u306E\u578B\u3001\u3069\u3046\u4F5C\u308B\uFF1F"],
  ["I checked the tides and the return buses, and narrowed it to three walkable routes.", "\u6F6E\u306E\u6E80\u3061\u5F15\u304D\u3068\u5E30\u308A\u306E\u30D0\u30B9\u3092\u8ABF\u3079\u3066\u3001\u6B69\u3051\u308B\u30EB\u30FC\u30C8\u30923\u6848\u306B\u7D5E\u3063\u305F\u3088\u3002"],
  ["I found two candidates.\n\n| Inn | To harbor | Breakfast | Notes |\n| --- | --- | --- | --- |\n| Shiokaze Inn | 5 min walk | Grilled fish set | Lighthouse view from the roof |\n| Lighthouse Road Hotel | 8 min walk | Bread and soup | Bicycles to rent |\n\nBoth serve breakfast from 7:00. Shiokaze Inn is handy on ferry days.", "2\u8ED2\u3092\u5019\u88DC\u306B\u3057\u305F\u3088\u3002\n\n| \u5BBF | \u6E2F\u307E\u3067 | \u671D\u3054\u306F\u3093 | \u30E1\u30E2 |\n| --- | --- | --- | --- |\n| \u6C50\u98A8\u8358 | \u5F92\u6B695\u5206 | \u713C\u304D\u9B5A\u5B9A\u98DF | \u5C4B\u4E0A\u304B\u3089\u706F\u53F0\u304C\u898B\u3048\u308B |\n| \u706F\u53F0\u901A\u308A\u30DB\u30C6\u30EB | \u5F92\u6B698\u5206 | \u30D1\u30F3\u3068\u30B9\u30FC\u30D7 | \u81EA\u8EE2\u8ECA\u3092\u501F\u308A\u3089\u308C\u308B |\n\n\u3069\u3061\u3089\u3082\u671D7\u6642\u304B\u3089\u671D\u3054\u306F\u3093\u3002\u30D5\u30A7\u30EA\u30FC\u306B\u4E57\u308B\u65E5\u306F\u6C50\u98A8\u8358\u304C\u4FBF\u5229\u3060\u3088\u3002"],
  ["Interview notes", "\u805E\u304D\u8FBC\u307F\u30E1\u30E2"],
  ["It is windy along the coast, so bring a light jacket.\n\n- Comfortable shoes with cushioned soles for the stairs\n- Two 500 ml bottles of water\n- Sun hat and a towel\n- A small flashlight\n- **Cash** (lighthouse tickets take coins only)\n\nIf you plan to take photos, bring a lens cloth too.", "\u6D77\u6CBF\u3044\u306F\u98A8\u304C\u5F37\u3044\u304B\u3089\u3001\u8584\u3044\u4E0A\u7740\u304C\u4E00\u679A\u3042\u308B\u3068\u5B89\u5FC3\u3002\n\n- \u6B69\u304D\u3084\u3059\u3044\u9774\uFF08\u968E\u6BB5\u7528\u306B\u30AF\u30C3\u30B7\u30E7\u30F3\u539A\u3081\uFF09\n- \u6C34 500ml \u30922\u672C\n- \u65E5\u5DEE\u3057\u3088\u3051\u306E\u5E3D\u5B50\u3068\u30BF\u30AA\u30EB\n- \u5C0F\u3055\u306A\u61D0\u4E2D\u96FB\u706F\n- **\u73FE\u91D1**\uFF08\u706F\u53F0\u306E\u5165\u5834\u5238\u306F\u5C0F\u92AD\u306E\u307F\uFF09\n\n\u5199\u771F\u3092\u64AE\u308B\u306A\u3089\u3001\u30EC\u30F3\u30BA\u62ED\u304D\u3082\u5FD8\u308C\u305A\u306B\u3002"],
  ["Let us meet on the roof at 18:50 on Friday. Moonrise is at 19:42, so I will tour the Summer Triangle before that.\n\n| Time | What to see | Direction | Snack |\n| --- | --- | --- | --- |\n| 19:00 | Summer Triangle | Southeast | Shooting star soda |\n| 19:40 | Moonrise | East | Moon phase cookies |\n| 20:15 | Orion preview | South | Orion pie |\n\nIf it clouds over, a star chart and cookies indoors will still be a hit.", "\u91D1\u66DC\u306E\u5C4B\u4E0A\u306F18:50\u96C6\u5408\u304C\u3088\u3055\u305D\u3046\u3002\u6708\u306E\u51FA\u306F19:42\u3001\u305D\u306E\u524D\u306B\u590F\u306E\u5927\u4E09\u89D2\u3092\u6848\u5185\u3057\u3088\u3046\u3002\n\n| \u6642\u523B | \u898B\u308B\u3082\u306E | \u65B9\u89D2 | \u304A\u3084\u3064 |\n| --- | --- | --- | --- |\n| 19:00 | \u590F\u306E\u5927\u4E09\u89D2 | \u5357\u6771 | \u6D41\u308C\u661F\u30BD\u30FC\u30C0 |\n| 19:40 | \u6708\u306E\u51FA | \u6771 | \u6708\u306E\u6E80\u3061\u6B20\u3051\u30AF\u30C3\u30AD\u30FC |\n| 20:15 | \u30AA\u30EA\u30AA\u30F3\u5EA7\u306E\u4E88\u7FD2 | \u5357 | \u30AA\u30EA\u30AA\u30F3\u5EA7\u30D1\u30A4 |\n\n\u66C7\u3063\u305F\u3089\u3001\u5BA4\u5185\u3067\u661F\u5EA7\u65E9\u898B\u76E4\u3068\u30AF\u30C3\u30AD\u30FC\u3060\u3051\u3067\u3082\u76DB\u308A\u4E0A\u304C\u308B\u3088\u3002"],
  ["Letter paper watermark", "\u4FBF\u7B8B\u306E\u900F\u304B\u3057\u6A21\u69D8"],
  ["Letter paper watermark\uFF5CA lemon shape shows in the light", "\u4FBF\u7B8B\u306E\u900F\u304B\u3057\u6A21\u69D8\uFF5C\u5149\u306B\u5F53\u3066\u308B\u3068\u30EC\u30E2\u30F3\u306E\u5F62\u304C\u898B\u3048\u308B"],
  ["Lighthouse trip plan", "\u706F\u53F0\u3081\u3050\u308A\u306E\u8A08\u753B"],
  ["Make a packing list for the lighthouse tour", "\u706F\u53F0\u3081\u3050\u308A\u306E\u6301\u3061\u7269\u30EA\u30B9\u30C8\u3092\u4F5C\u3063\u3066"],
  ["Make a schedule for Friday night on the roof. With snacks!", "\u91D1\u66DC\u306E\u5C4B\u4E0A\u89B3\u5BDF\u4F1A\u306E\u9032\u884C\u8868\u3092\u4F5C\u3063\u3066\u3002\u304A\u3084\u3064\u4ED8\u304D\u3067\uFF01"],
  ["Monthly plan", "\u6708\u984D\u30D7\u30E9\u30F3"],
  ["Moon phase cookies", "\u6708\u306E\u6E80\u3061\u6B20\u3051\u30AF\u30C3\u30AD\u30FC"],
  ["Moon phase cookies\uFF5CSeven shapes, waning to dark", "\u6708\u306E\u6E80\u3061\u6B20\u3051\u30AF\u30C3\u30AD\u30FC\uFF5C\u6B20\u3051\u3066\u3044\u304F\u5F62\u30927\u679A\u3067"],
  ["Mystery researcher", "\u5C0F\u3055\u306A\u8B0E\u306E\u8ABF\u67FB\u4FC2"],
  ["New thread", "\u65B0\u3057\u3044\u30B9\u30EC\u30C3\u30C9"],
  ["Nice, added to the viewing night notes. I will think of what to talk about until moonrise to match the snack. Once it is ready, I will put it in the schedule.", "\u3044\u3044\u306D\u3001\u89B3\u5BDF\u4F1A\u30E1\u30E2\u306B\u8DB3\u3057\u305F\u3088\u3002\u304A\u3084\u3064\u306B\u5408\u308F\u305B\u3066\u3001\u6708\u306E\u51FA\u307E\u3067\u306E\u5F85\u3061\u6642\u9593\u306B\u4F55\u3092\u8A71\u3059\u304B\u3082\u8003\u3048\u3066\u307F\u308B\u3002\u6E96\u5099\u304C\u3067\u304D\u305F\u3089\u9032\u884C\u8868\u3078\u66F8\u304D\u8FBC\u3082\u3046\u3002"],
  ["North cliff has 184 steps", "\u5317\u306E\u65AD\u5D16\u306F\u968E\u6BB5184\u6BB5"],
  ["North cliff route", "\u5317\u306E\u65AD\u5D16\u30EB\u30FC\u30C8"],
  ["North cliff route\uFF5C3 lighthouses on foot, about 9 km", "\u5317\u306E\u65AD\u5D16\u30EB\u30FC\u30C8\uFF5C\u706F\u53F03\u57FA\u3092\u6B69\u304F\u30FB\u7D049km"],
  ["Note the return bus times", "\u5E30\u308A\u306E\u30D0\u30B9\u306E\u6642\u523B\u3082\u30E1\u30E2\u3057\u3066"],
  ["Orion pie", "\u30AA\u30EA\u30AA\u30F3\u5EA7\u306E\u30D1\u30A4"],
  ["Orion pie\uFF5CThree stars joined with sweet bean paste", "\u30AA\u30EA\u30AA\u30F3\u5EA7\u306E\u30D1\u30A4\uFF5C\u4E09\u3064\u661F\u3092\u3042\u3093\u3053\u3067\u7D50\u3076"],
  ["Packing list", "\u6301\u3061\u7269\u30EA\u30B9\u30C8"],
  ["Pick a theme for the viewing night", "\u89B3\u5BDF\u4F1A\u306E\u30C6\u30FC\u30DE\u3092\u9078\u3093\u3067"],
  ["Pick constellations visible between sunset and moonrise", "\u65E5\u6CA1\u3068\u6708\u306E\u51FA\u306E\u9593\u306B\u898B\u3048\u308B\u661F\u5EA7\u3092\u9078\u3076"],
  ["Pie 22 min / cookies 12 min", "\u30D1\u30A4\u713C\u304D 22\u5206 / \u30AF\u30C3\u30AD\u30FC 12\u5206"],
  ["Postmark close-up notes", "\u6D88\u5370\u306E\u62E1\u5927\u30E1\u30E2"],
  ["Postmark town name", "\u6D88\u5370\u306E\u5C40\u540D"],
  ["Postmark town name\uFF5CA tiny boat mark on the harbor postmark", "\u6D88\u5370\u306E\u5C40\u540D\uFF5C\u6E2F\u5C40\u306E\u6D88\u5370\u306B\u5C0F\u3055\u306A\u8239\u306E\u30DE\u30FC\u30AF"],
  ["Recipe test notes", "\u30EC\u30B7\u30D4\u306E\u8A66\u4F5C\u30E1\u30E2"],
  ["Relaxed half-day route", "\u306E\u3093\u3073\u308A\u534A\u65E5\u30EB\u30FC\u30C8"],
  ["Relaxed half-day route\uFF5C1 lighthouse and a cafe, about 3 km", "\u306E\u3093\u3073\u308A\u534A\u65E5\u30EB\u30FC\u30C8\uFF5C\u706F\u53F01\u57FA\u3068\u30AB\u30D5\u30A7\u30FB\u7D043km"],
  ["Rooftop snack night", "\u5C4B\u4E0A\u304A\u3084\u3064\u89B3\u5BDF\u4F1A"],
  ["Rooftop visit notes", "\u5C4B\u4E0A\u306E\u4E0B\u898B\u30E1\u30E2"],
  ["Saturday high tide 10:40 / low tide 16:55", "\u571F\u66DC\u306E\u6E80\u6F6E 10:40 / \u5E72\u6F6E 16:55"],
  ["Saturday looks sunny from the morning. All three lighthouses are open, and only the north cliff lighthouse needs a climb of 184 steps.\n\nComparing the tide table with the return buses, visiting the north cliff in the morning should make the way back easier. The harbor town route lets you buy lunch at the morning market.\n\nWhich route should we plan around?", "\u9031\u672B\u306E\u571F\u66DC\u306F\u671D\u304B\u3089\u6674\u308C\u306E\u4E88\u5831\u3002\u706F\u53F0\u306F3\u57FA\u3068\u3082\u516C\u958B\u3055\u308C\u3066\u3044\u3066\u3001\u5317\u306E\u65AD\u5D16\u306E\u706F\u53F0\u3060\u3051\u306F\u968E\u6BB5184\u6BB5\u3092\u4E0A\u308B\u5FC5\u8981\u304C\u3042\u308B\u3002\n\n\u6F6E\u4F4D\u8868\u3068\u5E30\u308A\u306E\u30D0\u30B9\u3092\u898B\u6BD4\u3079\u308B\u3068\u3001\u5348\u524D\u4E2D\u306B\u5317\u306E\u65AD\u5D16\u3078\u5BC4\u3063\u3066\u304A\u304F\u3068\u5E30\u308A\u304C\u697D\u305D\u3046\u3002\u6E2F\u753A\u30EB\u30FC\u30C8\u306A\u3089\u671D\u5E02\u3067\u663C\u3054\u306F\u3093\u3092\u8CB7\u3048\u308B\u3002\n\n\u3069\u306E\u30EB\u30FC\u30C8\u3067\u7D44\u3082\u3046\u304B\uFF1F"],
  ["Seven shapes, waning to dark", "\u6B20\u3051\u3066\u3044\u304F\u5F62\u30927\u679A\u3067"],
  ["Shooting star soda", "\u6D41\u308C\u661F\u306E\u30BD\u30FC\u30C0"],
  ["Shooting star soda\uFF5CWith popping candy, night only", "\u6D41\u308C\u661F\u306E\u30BD\u30FC\u30C0\uFF5C\u306F\u3058\u3051\u308B\u98F4\u5165\u308A\u30FB\u591C\u9650\u5B9A"],
  ["Sky snack planner", "\u661F\u7A7A\u304A\u3084\u3064\u4FC2"],
  ["The building manager says someone walks past the post office around 7:00 every morning.", "\u7BA1\u7406\u3055\u3093\u306B\u805E\u3044\u305F\u3089\u3001\u6BCE\u671D7\u6642\u3054\u308D\u306B\u90F5\u4FBF\u5C40\u306E\u524D\u3092\u901A\u308B\u4EBA\u304C\u3044\u308B\u3063\u3066"],
  ["The morning letter mystery", "\u671D\u306E\u624B\u7D19\u306E\u8B0E"],
  ["The paper watermark is a lemon", "\u4FBF\u7B8B\u306E\u900F\u304B\u3057\u306F\u30EC\u30E2\u30F3\u578B"],
  ["Thinking", "\u601D\u8003"],
  ["Three stars joined with sweet bean paste", "\u4E09\u3064\u661F\u3092\u3042\u3093\u3053\u3067\u7D50\u3076"],
  ["Trip planner", "\u65C5\u306E\u8A08\u753B\u4FC2"],
  ["Understood, added to the case notes. Next, let us put the postmark and paper clues on a timeline and compare them with the harbor in the morning.", "\u4E86\u89E3\u3001\u8ABF\u67FB\u30E1\u30E2\u306B\u8FFD\u52A0\u3057\u305F\u3088\u3002\u6B21\u306F\u6D88\u5370\u3068\u4FBF\u7B8B\u306E\u624B\u304C\u304B\u308A\u3092\u6642\u7CFB\u5217\u306B\u4E26\u3079\u76F4\u3057\u3066\u3001\u671D\u306E\u6E2F\u306E\u69D8\u5B50\u3068\u7A81\u304D\u5408\u308F\u305B\u3066\u307F\u3088\u3046\u3002"],
  ["Weekend lighthouse tour: pick a route", "\u9031\u672B\u306E\u706F\u53F0\u3081\u3050\u308A\u3001\u30EB\u30FC\u30C8\u3092\u9078\u3093\u3067"],
  ["What should I check on a rooftop visit?", "\u5C4B\u4E0A\u306E\u4E0B\u898B\u3067\u6C17\u306B\u306A\u308B\u3053\u3068\u306F\uFF1F"],
  ["Which route should we take for the weekend lighthouse tour?", "\u9031\u672B\u306E\u706F\u53F0\u3081\u3050\u308A\u3001\u3069\u306E\u30EB\u30FC\u30C8\u306B\u3057\u3088\u3046\uFF1F"],
  ["Which snack should we make for the rooftop viewing?", "\u5C4B\u4E0A\u304A\u3084\u3064\u89B3\u5BDF\u4F1A\u306E\u30C6\u30FC\u30DE\u3001\u3069\u308C\u306B\u3057\u3088\u3046\uFF1F"],
  ["With popping candy, night only", "\u306F\u3058\u3051\u308B\u98F4\u5165\u308A\u30FB\u591C\u9650\u5B9A"],
  ['Zoomed in, the sail has tiny letters reading "LEMON". The harbor office has three commemorative postmarks, and the lemon one is summer only.\n\nOnly the letter paper sold at the harbor shop may get the summer postmark.', "\u62E1\u5927\u3059\u308B\u3068\u3001\u8239\u306E\u5E06\u306B\u5C0F\u3055\u306A\u6587\u5B57\u3067\u300CLEMON\u300D\u3068\u5165\u3063\u3066\u3044\u308B\u3002\u6E2F\u5C40\u306E\u8A18\u5FF5\u6D88\u5370\u306F3\u7A2E\u985E\u3042\u3063\u3066\u3001\u30EC\u30E2\u30F3\u578B\u306F\u590F\u9650\u5B9A\u306E\u3082\u306E\u3089\u3057\u3044\u3002\n\n\u590F\u306E\u8A18\u5FF5\u6D88\u5370\u304C\u62BC\u305B\u308B\u306E\u306F\u3001\u6E2F\u306E\u58F2\u5E97\u3067\u8CB7\u3063\u305F\u4FBF\u7B8B\u3060\u3051\u304B\u3082\u3057\u308C\u306A\u3044\u3002"]
]);
function localizeDemoText(text, locale) {
  if (locale !== "ja" || typeof text !== "string") return text;
  return DEMO_JA_MESSAGES.get(text) ?? text;
}

// server/accessGate.mjs
function resolveAccessConfigPath({ home = homedir(), env = process.env } = {}) {
  const configured = typeof env.ORCA_BOT_CHAT_ACCESS_CONFIG === "string" ? env.ORCA_BOT_CHAT_ACCESS_CONFIG.trim() : "";
  if (configured) return configured;
  return join(home, ".config", "orca-bot-chat", "access.json");
}
function parseAccessConfig(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("The access config is not valid JSON");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The access config must be a JSON object");
  }
  const parseList = (arr, field) => {
    if (!Array.isArray(arr)) throw new Error(`${field} must be an array`);
    return arr.map((item) => {
      if (typeof item !== "string" || !item.trim() || item !== item.trim()) {
        throw new Error(`${field} contains an invalid device name`);
      }
      return item.toLowerCase();
    });
  };
  return {
    computers: parseList(value.computers, "computers"),
    blocked: parseList(value.blocked, "blocked")
  };
}
function deviceAllowed(sources, device) {
  if (!device || typeof device.name !== "string" || typeof device.os !== "string") {
    return false;
  }
  const name = device.name.trim().toLowerCase();
  const os = device.os.trim().toLowerCase();
  if (!name || !os) return false;
  if (sources.blocked.includes(name)) return false;
  if (os === "ios" || os === "android") return true;
  return sources.computers.includes(name);
}
function isLoopbackAddress(address) {
  if (typeof address !== "string") return false;
  const normalized = address.trim().toLowerCase();
  return normalized === "127.0.0.1" || normalized === "::1" || normalized === "::ffff:127.0.0.1";
}
function parseWhoisDevice(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const node = value && typeof value === "object" ? value.Node : null;
  if (!node || typeof node !== "object") return null;
  let name = typeof node.ComputedName === "string" ? node.ComputedName.trim() : "";
  if (!name && typeof node.Name === "string") {
    name = node.Name.replace(/\.$/, "").split(".")[0]?.trim() ?? "";
  }
  if (!name) return null;
  const os = node.Hostinfo && typeof node.Hostinfo === "object" && typeof node.Hostinfo.OS === "string" ? node.Hostinfo.OS.trim() : "";
  return { name, os };
}
function whoisDevice(ip) {
  return new Promise((resolve2) => {
    execFile(
      "tailscale",
      ["whois", "--json", ip],
      { encoding: "utf8", timeout: 2e3, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        resolve2(error ? null : parseWhoisDevice(String(stdout ?? "")));
      }
    );
  });
}
function singleHeader(rawHeaders, targetLower) {
  const values = [];
  for (let i = 0; i + 1 < rawHeaders.length; i += 2) {
    if (rawHeaders[i].toLowerCase() === targetLower) {
      values.push(rawHeaders[i + 1]);
    }
  }
  return values.length === 1 ? values[0] : null;
}
function sourceFromHeaders(rawHeaders) {
  const value = singleHeader(rawHeaders, "x-forwarded-for");
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed !== value || !trimmed || trimmed.includes(",") || /\s/.test(trimmed)) {
    return null;
  }
  return isIP(trimmed) === 4 || isIP(trimmed) === 6 ? trimmed : null;
}
function escapeHtml(value) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value).replace(/[&<>"']/g, (ch) => map[ch]);
}
function renderDeniedPage(deviceName, locale = "en") {
  const text = deniedPageTexts(locale === "ja" ? "ja" : "en");
  const name = deviceName && deviceName.trim() ? deviceName.trim() : null;
  const deviceLine = name ? `<p class="device">${text.deviceLabel}: ${escapeHtml(name)}</p>
` : "";
  const ask = text.ask(name);
  return `<!doctype html>
<html lang="${text.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${text.title}</title>
<style>
html { height: 100%; }
body { margin: 0; min-height: 100%; display: grid; place-items: center; background: #111; color: #f2f2f2; font-family: system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; }
main { width: min(100% - 2rem, 36rem); padding: 1rem 0; text-align: center; line-height: 1.9; }
.device { margin: 0 0 0.75rem; font-size: 1.35rem; font-weight: 600; overflow-wrap: anywhere; }
.ask { margin: 0; font-size: 1rem; overflow-wrap: anywhere; }
</style>
</head>
<body>
<main>
${deviceLine}<p class="ask">${escapeHtml(ask)}</p>
</main>
</body>
</html>
`;
}
function createAccessGate({
  ownerLogin,
  accessConfigFile,
  lookupDevice = whoisDevice,
  loadConfigText = (file) => readFileSync(file, "utf8"),
  cacheMs = 2 * 60 * 1e3,
  now = () => Date.now()
}) {
  const normalizedOwner = typeof ownerLogin === "string" && ownerLogin.trim() ? ownerLogin.trim() : null;
  if (normalizedOwner && /\s/.test(normalizedOwner)) {
    throw new Error("Invalid ownerLogin");
  }
  const ownerDigest = normalizedOwner ? createHash("sha256").update(normalizedOwner, "utf8").digest() : null;
  const cache = /* @__PURE__ */ new Map();
  const inflight = /* @__PURE__ */ new Map();
  async function resolveDevice(ip) {
    const hit = cache.get(ip);
    if (hit && now() - hit.at < cacheMs) return hit.device;
    if (inflight.has(ip)) return inflight.get(ip);
    const p = Promise.resolve().then(() => lookupDevice(ip)).catch(() => null).then((device) => {
      inflight.delete(ip);
      if (device) cache.set(ip, { device, at: now() });
      else cache.delete(ip);
      return device;
    });
    inflight.set(ip, p);
    return p;
  }
  return async function checkAccess(rawHeaders, context = {}) {
    const login = singleHeader(rawHeaders, "tailscale-user-login");
    const forwarded = singleHeader(rawHeaders, "x-forwarded-for");
    if (!login && !forwarded) {
      return {
        admitted: isLoopbackAddress(context.remoteAddress),
        deviceName: null,
        device: null
      };
    }
    if (!ownerDigest || !login) return { admitted: false, deviceName: null };
    const digest = createHash("sha256").update(login, "utf8").digest();
    if (!timingSafeEqual(digest, ownerDigest)) {
      return { admitted: false, deviceName: null };
    }
    const ip = sourceFromHeaders(rawHeaders);
    if (!ip) return { admitted: false, deviceName: null };
    const device = await resolveDevice(ip);
    if (!device) return { admitted: false, deviceName: null };
    const deviceName = device.name.trim() || null;
    let sources;
    try {
      sources = parseAccessConfig(loadConfigText(accessConfigFile));
    } catch {
      return { admitted: false, deviceName };
    }
    if (!deviceAllowed(sources, device)) {
      return { admitted: false, deviceName };
    }
    return { admitted: true, device };
  };
}

// server/webpush.mjs
import {
  createCipheriv,
  createECDH,
  createHash as createHash2,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  sign as cryptoSign
} from "node:crypto";
import http from "node:http";
import https from "node:https";
var PUSH_ENDPOINT_HOSTS = /* @__PURE__ */ new Set([
  "fcm.googleapis.com",
  "android.clients.google.com",
  "web.push.apple.com",
  "updates.push.services.mozilla.com"
]);
var MAX_ENDPOINT_LENGTH = 2048;
var RECORD_SIZE = 4096;
var B64URL_RE = /^[A-Za-z0-9_-]+={0,2}$/;
var TOPIC_RE = /^[A-Za-z0-9_-]{1,32}$/;
function pushTopicForUid(uid) {
  return createHash2("sha256").update(String(uid), "utf8").digest("base64url").slice(0, 32);
}
function b64urlEncode(buf) {
  return Buffer.from(buf).toString("base64url");
}
function b64urlDecode(text) {
  if (typeof text !== "string" || !text || !B64URL_RE.test(text) || text.length % 4 === 1) {
    throw new Error("Invalid base64url value");
  }
  return Buffer.from(text, "base64url");
}
function publicKeyUncompressedB64(keyObject) {
  const pub = keyObject.type === "public" ? keyObject : createPublicKey(keyObject);
  const jwk = pub.export({ format: "jwk" });
  if (jwk.kty !== "EC" || jwk.crv !== "P-256" || !jwk.x || !jwk.y) {
    throw new Error("Not a P-256 key");
  }
  const x = Buffer.from(jwk.x, "base64url");
  const y = Buffer.from(jwk.y, "base64url");
  if (x.length !== 32 || y.length !== 32) {
    throw new Error("Invalid P-256 public key length");
  }
  return b64urlEncode(Buffer.concat([Buffer.from([4]), x, y]));
}
function generateVapidKeyPair() {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString("utf8");
  const publicKeyB64 = publicKeyUncompressedB64(privateKey);
  return { privateKey, pem, publicKeyB64 };
}
function loadVapidKeyPair(pem) {
  if (typeof pem !== "string" || !pem.includes("PRIVATE KEY")) {
    throw new Error("Invalid VAPID private key format");
  }
  const privateKey = createPrivateKey({ key: pem, format: "pem" });
  if (privateKey.asymmetricKeyType !== "ec" || privateKey.asymmetricKeyDetails?.namedCurve !== "prime256v1") {
    throw new Error("VAPID private key is not a P-256 key");
  }
  return {
    privateKey,
    pem,
    publicKeyB64: publicKeyUncompressedB64(privateKey)
  };
}
function buildVapidJwt(endpoint, privateKey, subject, nowSeconds = Math.floor(Date.now() / 1e3)) {
  if (typeof endpoint !== "string" || typeof subject !== "string" || !subject) {
    throw new Error("Invalid VAPID parameters");
  }
  const parsed = new URL(endpoint);
  const aud = `${parsed.protocol}//${parsed.host}`;
  const headerB64 = b64urlEncode(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claimsB64 = b64urlEncode(
    JSON.stringify({
      aud,
      exp: nowSeconds + 12 * 3600,
      sub: subject
    })
  );
  const signingInput = `${headerB64}.${claimsB64}`;
  const rawSig = cryptoSign("sha256", Buffer.from(signingInput, "ascii"), {
    key: privateKey,
    dsaEncoding: "ieee-p1363"
  });
  return `${signingInput}.${b64urlEncode(rawSig)}`;
}
function validateEndpoint(endpoint, { allowedHosts = PUSH_ENDPOINT_HOSTS, allowHttp = false } = {}) {
  if (typeof endpoint !== "string" || !endpoint || endpoint.length > MAX_ENDPOINT_LENGTH) {
    throw new Error("Invalid notification endpoint");
  }
  for (let i = 0; i < endpoint.length; i += 1) {
    const code = endpoint.charCodeAt(i);
    if (code <= 32 || code === 127 || endpoint[i] === "\\") {
      throw new Error("Invalid notification endpoint");
    }
  }
  let parsed;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error("Invalid notification endpoint");
  }
  const isHttps = parsed.protocol === "https:";
  const isHttp = parsed.protocol === "http:" && allowHttp;
  if (!isHttps && !isHttp) {
    throw new Error("Invalid notification endpoint protocol");
  }
  if (!parsed.hostname || parsed.username || parsed.password || parsed.hash) {
    throw new Error("Invalid notification endpoint");
  }
  if (parsed.port && !allowHttp) {
    throw new Error("A port cannot be specified for the notification endpoint");
  }
  if (!allowedHosts.has(parsed.hostname)) {
    throw new Error("Notification host is not allowed");
  }
  return endpoint;
}
function assertValidP256UncompressedPoint(raw) {
  if (!Buffer.isBuffer(raw) || raw.length !== 65 || raw[0] !== 4) {
    throw new Error("Invalid p256dh public key length");
  }
  const x = raw.subarray(1, 33).toString("base64url");
  const y = raw.subarray(33, 65).toString("base64url");
  try {
    createPublicKey({
      key: { kty: "EC", crv: "P-256", x, y },
      format: "jwk"
    });
  } catch {
    throw new Error("The p256dh public key is not a point on the curve");
  }
}
function validateSubscription(data, { allowedHosts = PUSH_ENDPOINT_HOSTS, allowHttp = false } = {}) {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid subscription data");
  }
  const endpoint = validateEndpoint(data.endpoint, { allowedHosts, allowHttp });
  const keys = data.keys;
  if (!keys || typeof keys !== "object") {
    throw new Error("Subscription keys are missing");
  }
  const p256dhRaw = b64urlDecode(keys.p256dh);
  assertValidP256UncompressedPoint(p256dhRaw);
  const authRaw = b64urlDecode(keys.auth);
  if (authRaw.length !== 16) {
    throw new Error("Invalid auth key length");
  }
  return {
    endpoint,
    p256dh: b64urlEncode(p256dhRaw),
    auth: b64urlEncode(authRaw)
  };
}
function encryptPayload(payloadBuf, uaPublicRaw, authRaw, { salt = randomBytes(16) } = {}) {
  const payload = Buffer.from(payloadBuf);
  const uaPublic = Buffer.from(uaPublicRaw);
  const auth = Buffer.from(authRaw);
  assertValidP256UncompressedPoint(uaPublic);
  if (auth.length !== 16 || salt.length !== 16) {
    throw new Error("Invalid encryption parameter length");
  }
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0", "ascii"), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", shared, auth, keyInfo, 32));
  const cek = Buffer.from(
    hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0", "ascii"), 16)
  );
  const nonce = Buffer.from(
    hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0", "ascii"), 12)
  );
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([
    cipher.update(Buffer.concat([payload, Buffer.from([2])])),
    cipher.final(),
    cipher.getAuthTag()
  ]);
  const header = Buffer.alloc(16 + 4 + 1 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(asPublic.length, 20);
  asPublic.copy(header, 21);
  return Buffer.concat([header, encrypted]);
}
function sendWebPush(subscription, payloadBuf, {
  privateKey,
  publicKeyB64,
  subject = "mailto:noreply@example.com",
  allowHttp = false,
  timeoutMs = 1e4,
  topic,
  ttl = "86400"
}) {
  return new Promise((resolveResult) => {
    try {
      const endpoint = subscription?.endpoint;
      if (typeof endpoint !== "string" || !endpoint) {
        resolveResult("error");
        return;
      }
      const parsed = new URL(endpoint);
      if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && allowHttp)) {
        resolveResult("error");
        return;
      }
      const body = encryptPayload(
        Buffer.from(payloadBuf),
        b64urlDecode(subscription.p256dh),
        b64urlDecode(subscription.auth)
      );
      const token = buildVapidJwt(endpoint, privateKey, subject);
      const transport = parsed.protocol === "https:" ? https : http;
      const headers = {
        Authorization: `vapid t=${token}, k=${publicKeyB64}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "Content-Length": String(body.length),
        TTL: String(ttl),
        Urgency: "high"
      };
      if (typeof topic === "string" && TOPIC_RE.test(topic)) {
        headers.Topic = topic;
      }
      const req = transport.request(
        parsed,
        {
          method: "POST",
          timeout: timeoutMs,
          headers
        },
        (res) => {
          res.resume();
          const code = res.statusCode || 0;
          if (code >= 200 && code < 300) {
            resolveResult("ok");
          } else if (code === 404 || code === 410) {
            resolveResult("gone");
          } else {
            resolveResult("error");
          }
        }
      );
      req.on("timeout", () => {
        req.destroy();
        resolveResult("error");
      });
      req.on("error", () => {
        resolveResult("error");
      });
      req.end(body);
    } catch {
      resolveResult("error");
    }
  });
}

// server/demo.mjs
var BOT_TONE_CLASSES = [
  "bot-tone-slate",
  "bot-tone-amber",
  "bot-tone-stone",
  "bot-tone-teal",
  "bot-tone-ink",
  "bot-tone-olive"
];
function botMonogram(name) {
  return Array.from(String(name ?? "").trim()).slice(0, 2).join("") || "?";
}
function botToneClass(name) {
  let hash = 0;
  for (const ch of String(name ?? "")) {
    hash = Math.imul(hash, 31) + (ch.codePointAt(0) ?? 0) >>> 0;
  }
  return BOT_TONE_CLASSES[hash % BOT_TONE_CLASSES.length];
}
function demoText(en) {
  return en;
}
function localizeDemoValue(value, locale) {
  if (Array.isArray(value)) return value.map((item) => localizeDemoValue(item, locale));
  if (typeof value === "string") return localizeDemoText(value, locale);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = localizeDemoValue(item, locale);
    return out;
  }
  return value;
}
var DEMO_BOTS = [
  {
    id: "Atlas",
    orcaBotId: "bot-atlas",
    hostId: "local",
    hostName: "local",
    name: "Atlas",
    role: demoText("Trip planner"),
    monogram: botMonogram("Atlas"),
    toneClass: botToneClass("Atlas")
  },
  {
    id: "Nova",
    orcaBotId: "bot-nova",
    hostId: "local",
    hostName: "local",
    name: "Nova",
    role: demoText("Sky snack planner"),
    monogram: botMonogram("Nova"),
    toneClass: botToneClass("Nova")
  },
  {
    id: "Scout",
    orcaBotId: "bot-scout",
    hostId: "local",
    hostName: "local",
    name: "Scout",
    role: demoText("Mystery researcher"),
    monogram: botMonogram("Scout"),
    toneClass: botToneClass("Scout")
  }
];
var MINUTE = 6e4;
var HOUR = 60 * MINUTE;
function ageLabel(updatedAtMs, nowMs) {
  const diffMin = Math.max(0, Math.round((nowMs - updatedAtMs) / MINUTE));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const hours = Math.round(diffMin / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : `${days}d ago`;
}
function minutesAgo(updatedAtMs, nowMs) {
  return Math.max(0, Math.round((nowMs - updatedAtMs) / MINUTE));
}
function createInitialItems(nowMs) {
  return [
    {
      uid: "demo-scout-letter",
      number: 27,
      botId: "Scout",
      orcaBotId: "bot-scout",
      hostId: "local",
      hostName: "local",
      othersEventNum: 27,
      snoozedUntil: 0,
      project: demoText("The morning letter mystery"),
      title: demoText("A letter with no sender: where do you look first?"),
      questionId: "q-demo-scout-letter",
      question: demoText("An unsigned letter arrives every morning. Where do you look first?"),
      decisions: [
        {
          question: demoText("An unsigned letter arrives every morning. Where do you look first?"),
          options: [
            {
              label: demoText("Letter paper watermark"),
              detail: demoText("A lemon shape shows in the light"),
              rawLabel: demoText("Letter paper watermark\uFF5CA lemon shape shows in the light"),
              recommended: true
            },
            {
              label: demoText("Postmark town name"),
              detail: demoText("A tiny boat mark on the harbor postmark"),
              rawLabel: demoText("Postmark town name\uFF5CA tiny boat mark on the harbor postmark")
            },
            {
              label: demoText("Delivery time record"),
              detail: demoText("Compare with the building notes"),
              rawLabel: demoText("Delivery time record\uFF5CCompare with the building notes")
            }
          ]
        }
      ],
      summary: demoText("All three postmarks are from the harbor office. The paper has the same lemon watermark."),
      fullContext: demoText("Every morning around 7, an unsigned letter arrives in the mailbox. No sender name, just a short line and a small drawing inside.\n\nWith the three letters from Monday to Wednesday side by side, all arrived during the 7:00 hour and all carry the harbor postmark. Held to the light, the paper shows a faint lemon watermark.\n\nWhere do you want to look first?"),
      links: [],
      images: [],
      updatedAtMs: nowMs - 3 * MINUTE,
      unread: true,
      status: "needs_you"
    },
    {
      uid: "demo-atlas-lighthouse",
      number: 12,
      botId: "Atlas",
      orcaBotId: "bot-atlas",
      hostId: "local",
      hostName: "local",
      othersEventNum: 12,
      snoozedUntil: 0,
      project: demoText("Lighthouse trip plan"),
      title: demoText("Weekend lighthouse tour: pick a route"),
      questionId: "q-demo-atlas-lighthouse",
      question: demoText("Which route should we take for the weekend lighthouse tour?"),
      decisions: [
        {
          question: demoText("Which route should we take for the weekend lighthouse tour?"),
          options: [
            {
              label: demoText("North cliff route"),
              detail: demoText("3 lighthouses on foot, about 9 km"),
              rawLabel: demoText("North cliff route\uFF5C3 lighthouses on foot, about 9 km"),
              recommended: true
            },
            {
              label: demoText("Harbor town route"),
              detail: demoText("Ferry and morning market, about 5 km"),
              rawLabel: demoText("Harbor town route\uFF5CFerry and morning market, about 5 km")
            },
            {
              label: demoText("Relaxed half-day route"),
              detail: demoText("1 lighthouse and a cafe, about 3 km"),
              rawLabel: demoText("Relaxed half-day route\uFF5C1 lighthouse and a cafe, about 3 km")
            }
          ]
        }
      ],
      summary: demoText("I checked the tides and the return buses, and narrowed it to three walkable routes."),
      fullContext: demoText("Saturday looks sunny from the morning. All three lighthouses are open, and only the north cliff lighthouse needs a climb of 184 steps.\n\nComparing the tide table with the return buses, visiting the north cliff in the morning should make the way back easier. The harbor town route lets you buy lunch at the morning market.\n\nWhich route should we plan around?"),
      links: [],
      images: [],
      updatedAtMs: nowMs - 14 * MINUTE,
      unread: false,
      status: "needs_you"
    },
    {
      uid: "demo-nova-stargazing",
      number: 9,
      botId: "Nova",
      orcaBotId: "bot-nova",
      hostId: "local",
      hostName: "local",
      othersEventNum: 9,
      snoozedUntil: 0,
      project: demoText("Rooftop snack night"),
      title: demoText("Pick a theme for the viewing night"),
      questionId: "q-demo-nova-stargazing",
      question: demoText("Which snack should we make for the rooftop viewing?"),
      decisions: [
        {
          question: demoText("Which snack should we make for the rooftop viewing?"),
          options: [
            {
              label: demoText("Shooting star soda"),
              detail: demoText("With popping candy, night only"),
              rawLabel: demoText("Shooting star soda\uFF5CWith popping candy, night only"),
              recommended: true
            },
            {
              label: demoText("Orion pie"),
              detail: demoText("Three stars joined with sweet bean paste"),
              rawLabel: demoText("Orion pie\uFF5CThree stars joined with sweet bean paste")
            },
            {
              label: demoText("Moon phase cookies"),
              detail: demoText("Seven shapes, waning to dark"),
              rawLabel: demoText("Moon phase cookies\uFF5CSeven shapes, waning to dark")
            }
          ]
        }
      ],
      summary: demoText("For the new moon, I came up with three star-themed snacks."),
      fullContext: demoText("Friday night is close to the new moon, and from the roof we can look for the Summer Triangle and preview Orion. Moonrise is at 19:42, so the sky is dark for a while before that.\n\nI want snacks that go with talking about the stars. The soda matches the night sky, and the cookies make a moon-phase ordering quiz.\n\nWhich theme should we go with?"),
      links: [],
      images: [],
      updatedAtMs: nowMs - 26 * MINUTE,
      unread: false,
      status: "needs_you"
    }
  ];
}
function createInitialSessions(nowMs) {
  const sessions = /* @__PURE__ */ new Map();
  const add = (session) => {
    sessions.set(session.sessionId, session);
    return session;
  };
  add({
    sessionId: "demo-atlas-home",
    botId: "Atlas",
    orcaBotId: "bot-atlas",
    title: "Home",
    isHome: true,
    live: "idle",
    unread: false,
    updatedAtMs: nowMs - 4 * MINUTE,
    entries: [
      {
        id: "a-h-1",
        kind: "message",
        role: "user",
        text: demoText("Can you narrow the weekend lighthouse tour to three walkable routes?"),
        visuals: []
      },
      {
        id: "a-h-2",
        kind: "activity",
        count: 4,
        tools: ["tide-table", "map-note", "bus-timetable", "route-diff"],
        steps: [
          {
            kind: "thought",
            label: demoText("Thinking"),
            detail: demoText("Compare the tide table with the bus schedule")
          },
          {
            kind: "tool",
            label: "tide-table",
            detail: demoText("Saturday high tide 10:40 / low tide 16:55")
          },
          {
            kind: "tool",
            label: "map-note",
            detail: demoText("North cliff has 184 steps")
          },
          { kind: "diff", label: "diff", detail: "route-notes.md" }
        ]
      },
      {
        id: "a-h-3",
        kind: "message",
        role: "assistant",
        text: demoText("Here are three routes compared. The cliff route has the best views, but the most stairs.\n\n| Route | Distance | Lighthouses | Return bus |\n| --- | --- | --- | --- |\n| North cliff | 9 km | 3 | 16:20 / 17:05 |\n| Harbor town | 5 km | 1 | 15:40 / 16:10 / 17:00 |\n| Relaxed half-day | 3 km | 1 | 14:30 / 16:00 |\n\n**The north cliff route is my pick.** If you reach the lighthouse in the morning, you have plenty of time for the return bus. Let me know which one you choose."),
        visuals: []
      }
    ]
  });
  add({
    sessionId: "demo-atlas-gear",
    botId: "Atlas",
    orcaBotId: "bot-atlas",
    title: demoText("Packing list"),
    isHome: false,
    live: "replying",
    unread: false,
    updatedAtMs: nowMs - 2 * MINUTE,
    queuedMessages: [
      {
        messageId: "demo-queued-1",
        state: "waiting",
        text: demoText("Add sunscreen too")
      },
      {
        messageId: "demo-queued-2",
        state: "waiting",
        text: demoText("Note the return bus times")
      }
    ],
    entries: [
      {
        id: "a-g-1",
        kind: "message",
        role: "user",
        text: demoText("Make a packing list for the lighthouse tour"),
        visuals: []
      },
      {
        id: "a-g-2",
        kind: "message",
        role: "assistant",
        text: demoText("It is windy along the coast, so bring a light jacket.\n\n- Comfortable shoes with cushioned soles for the stairs\n- Two 500 ml bottles of water\n- Sun hat and a towel\n- A small flashlight\n- **Cash** (lighthouse tickets take coins only)\n\nIf you plan to take photos, bring a lens cloth too."),
        visuals: []
      },
      {
        id: "a-g-3",
        kind: "message",
        role: "user",
        text: demoText("Add what I need in case it rains"),
        visuals: []
      }
    ]
  });
  add({
    sessionId: "demo-atlas-inn",
    botId: "Atlas",
    orcaBotId: "bot-atlas",
    title: demoText("Harbor inn notes"),
    isHome: false,
    live: "idle",
    unread: false,
    updatedAtMs: nowMs - 2 * HOUR,
    entries: [
      {
        id: "a-i-1",
        kind: "message",
        role: "user",
        text: demoText("Any inns near the harbor that include breakfast?"),
        visuals: []
      },
      {
        id: "a-i-2",
        kind: "message",
        role: "assistant",
        text: demoText("I found two candidates.\n\n| Inn | To harbor | Breakfast | Notes |\n| --- | --- | --- | --- |\n| Shiokaze Inn | 5 min walk | Grilled fish set | Lighthouse view from the roof |\n| Lighthouse Road Hotel | 8 min walk | Bread and soup | Bicycles to rent |\n\nBoth serve breakfast from 7:00. Shiokaze Inn is handy on ferry days."),
        visuals: []
      }
    ]
  });
  add({
    sessionId: "demo-nova-home",
    botId: "Nova",
    orcaBotId: "bot-nova",
    title: "Home",
    isHome: true,
    live: "idle",
    unread: false,
    updatedAtMs: nowMs - 9 * MINUTE,
    entries: [
      {
        id: "n-h-1",
        kind: "message",
        role: "user",
        text: demoText("Make a schedule for Friday night on the roof. With snacks!"),
        visuals: []
      },
      {
        id: "n-h-2",
        kind: "activity",
        count: 3,
        tools: ["moonrise-calc", "recipe-timer", "sky-map"],
        steps: [
          {
            kind: "thought",
            label: demoText("Thinking"),
            detail: demoText("Pick constellations visible between sunset and moonrise")
          },
          {
            kind: "tool",
            label: "moonrise-calc",
            detail: demoText("Friday moonrise 19:42")
          },
          {
            kind: "tool",
            label: "recipe-timer",
            detail: demoText("Pie 22 min / cookies 12 min")
          }
        ]
      },
      {
        id: "n-h-3",
        kind: "message",
        role: "assistant",
        text: demoText("Let us meet on the roof at 18:50 on Friday. Moonrise is at 19:42, so I will tour the Summer Triangle before that.\n\n| Time | What to see | Direction | Snack |\n| --- | --- | --- | --- |\n| 19:00 | Summer Triangle | Southeast | Shooting star soda |\n| 19:40 | Moonrise | East | Moon phase cookies |\n| 20:15 | Orion preview | South | Orion pie |\n\nIf it clouds over, a star chart and cookies indoors will still be a hit."),
        visuals: []
      }
    ]
  });
  add({
    sessionId: "demo-nova-recipe",
    botId: "Nova",
    orcaBotId: "bot-nova",
    title: demoText("Recipe test notes"),
    isHome: false,
    live: "idle",
    unread: false,
    updatedAtMs: nowMs - 52 * MINUTE,
    entries: [
      {
        id: "n-r-1",
        kind: "message",
        role: "user",
        text: demoText("How do I make the moon phase cookie shapes?"),
        visuals: []
      },
      {
        id: "n-r-2",
        kind: "message",
        role: "assistant",
        text: demoText("Bake seven round cookies, then trim the edge into phases while they are still warm.\n\n1. Roll the cookie dough to 5 mm thick\n2. Cut seven rounds, 6 cm across\n3. 30 seconds after baking, use a round cutter to shape crescent through full moon\n4. Arrange them on a plate in waxing order\n\nTake the thinner edges out of the oven early to keep the color even."),
        visuals: []
      }
    ]
  });
  add({
    sessionId: "demo-nova-rooftop",
    botId: "Nova",
    orcaBotId: "bot-nova",
    title: demoText("Rooftop visit notes"),
    isHome: false,
    live: "idle",
    unread: false,
    updatedAtMs: nowMs - 3 * HOUR,
    entries: [
      {
        id: "n-o-1",
        kind: "message",
        role: "user",
        text: demoText("What should I check on a rooftop visit?"),
        visuals: []
      },
      {
        id: "n-o-2",
        kind: "message",
        role: "assistant",
        text: demoText("A water tower on the east side blocks the view briefly at moonrise. Laying the mat **along the southeast railing** looks best.\n\n- Use only red lights\n- It gets windy, so weigh down the paper cups\n- Bring one extension cord for power"),
        visuals: []
      }
    ]
  });
  add({
    sessionId: "demo-scout-home",
    botId: "Scout",
    orcaBotId: "bot-scout",
    title: "Home",
    isHome: true,
    live: "idle",
    unread: true,
    updatedAtMs: nowMs - 1 * MINUTE,
    entries: [
      {
        id: "s-h-1",
        kind: "message",
        role: "assistant",
        text: demoText("Good. Let us line up the three letters you have and look for what they share. I would record the postmark, the paper, and the delivery time in that order."),
        visuals: []
      },
      {
        id: "s-h-2",
        kind: "message",
        role: "user",
        text: demoText("Done. Monday 7:12, Tuesday 7:09, Wednesday 7:11. All postmarked at the harbor office."),
        visuals: []
      },
      {
        id: "s-h-3",
        kind: "activity",
        count: 3,
        tools: ["stamp-lens", "paper-light", "timeline-note"],
        steps: [
          {
            kind: "thought",
            label: demoText("Thinking"),
            detail: demoText("Compare arrival times with postmark positions")
          },
          {
            kind: "tool",
            label: "stamp-lens",
            detail: demoText("Found a tiny boat mark on the postmark")
          },
          {
            kind: "tool",
            label: "paper-light",
            detail: demoText("The paper watermark is a lemon")
          }
        ]
      },
      {
        id: "s-h-4",
        kind: "message",
        role: "assistant",
        text: demoText("All three arriving at almost the same time is interesting. Someone may walk near the harbor around 7:00.\n\n| Day | Arrived | Postmark | Watermark |\n| --- | --- | --- | --- |\n| Monday | 7:12 | Harbor | Lemon |\n| Tuesday | 7:09 | Harbor | Lemon |\n| Wednesday | 7:11 | Harbor | Lemon |\n\n**Next, let us zoom in on the boat mark on the postmark.** I remember seeing the same paper at the old harbor shop."),
        visuals: []
      }
    ]
  });
  add({
    sessionId: "demo-scout-notes",
    botId: "Scout",
    orcaBotId: "bot-scout",
    title: demoText("Interview notes"),
    isHome: false,
    live: "idle",
    unread: false,
    updatedAtMs: nowMs - 32 * MINUTE,
    entries: [
      {
        id: "s-n-1",
        kind: "message",
        role: "user",
        text: demoText("The building manager says someone walks past the post office around 7:00 every morning."),
        visuals: []
      },
      {
        id: "s-n-2",
        kind: "message",
        role: "assistant",
        text: demoText("A good lead. The harbor office opens at 7:00 sharp, so the letter may have been mailed just before.\n\n- Someone on a morning walk\n- A delivery driver for the nearby bakery\n- The pier cleaning crew\n\nTomorrow morning, let us watch the front of the harbor office for ten minutes from 7:00."),
        visuals: []
      }
    ]
  });
  add({
    sessionId: "demo-scout-stamps",
    botId: "Scout",
    orcaBotId: "bot-scout",
    title: demoText("Postmark close-up notes"),
    isHome: false,
    live: "idle",
    unread: false,
    updatedAtMs: nowMs - 4 * HOUR,
    entries: [
      {
        id: "s-s-1",
        kind: "message",
        role: "user",
        text: demoText("Do you know what the boat mark on the postmark means?"),
        visuals: []
      },
      {
        id: "s-s-2",
        kind: "message",
        role: "assistant",
        text: demoText('Zoomed in, the sail has tiny letters reading "LEMON". The harbor office has three commemorative postmarks, and the lemon one is summer only.\n\nOnly the letter paper sold at the harbor shop may get the summer postmark.'),
        visuals: []
      }
    ]
  });
  return sessions;
}
function replyForBot(botId) {
  if (botId === "Atlas") {
    return demoText("Got it. I will add it to the route notes and check the tide times and bus frequency again. Once we have the next candidates, let us compare distance and step count side by side.");
  }
  if (botId === "Nova") {
    return demoText("Nice, added to the viewing night notes. I will think of what to talk about until moonrise to match the snack. Once it is ready, I will put it in the schedule.");
  }
  return demoText("Understood, added to the case notes. Next, let us put the postmark and paper clues on a timeline and compare them with the harbor in the morning.");
}
function demoQueuedEntries(session) {
  return (Array.isArray(session.queuedMessages) ? session.queuedMessages : []).filter((qm) => qm && qm.state !== "withdrawn" && qm.state !== "dispatched").map((qm, idx) => ({
    id: `queued-${String(qm.messageId || idx)}`,
    ...typeof qm.messageId === "string" && qm.messageId ? { queuedMessageId: qm.messageId } : {},
    kind: "message",
    role: "user",
    queued: true,
    text: qm.text,
    visuals: []
  })).filter((entry) => entry.text && (typeof entry.text !== "string" || entry.text.trim()));
}
function previewOf(session, locale = "en") {
  for (let i = session.entries.length - 1; i >= 0; i -= 1) {
    const entry = session.entries[i];
    const text = localizeDemoValue(entry?.text, locale);
    if (entry?.kind === "message" && typeof text === "string" && text.trim()) {
      const flat = text.replace(/\s+/g, " ").trim();
      return flat.length > 72 ? `${flat.slice(0, 72)}\u2026` : flat;
    }
  }
  return "";
}
function createDemoRpcClient({ now = Date.now } = {}) {
  const createdAt = now();
  const bots = Object.fromEntries(DEMO_BOTS.map((bot) => [bot.name, { ...bot }]));
  const demoItems = createInitialItems(createdAt);
  const sessions = createInitialSessions(createdAt);
  let sequence = 100;
  function findSession(sessionId) {
    return sessions.get(sessionId) ?? null;
  }
  function findBotByOrcaId(orcaBotId) {
    return DEMO_BOTS.find((bot) => bot.orcaBotId === orcaBotId || bot.id === orcaBotId) ?? null;
  }
  function createSession(bot, isHome) {
    sequence += 1;
    const session = {
      sessionId: `demo-${bot.name.toLowerCase()}-${sequence}`,
      botId: bot.name,
      orcaBotId: bot.orcaBotId,
      title: isHome ? "Home" : demoText("New thread"),
      isHome,
      live: "idle",
      unread: false,
      updatedAtMs: now(),
      queuedMessages: [],
      entries: []
    };
    sessions.set(session.sessionId, session);
    return session;
  }
  return {
    async fetchAllInbox(nowMs = now(), { locale = "en" } = {}) {
      const items = demoItems.map(({ updatedAtMs, ...item }) => {
        const decisions = item.decisions.map((decision) => ({
          ...decision,
          options: decision.options.map((option) => ({ ...option }))
        }));
        return {
          ...item,
          decisions,
          options: decisions[0]?.options ?? [],
          updatedAtMinutesAgo: minutesAgo(updatedAtMs, nowMs),
          updatedLabel: ageLabel(updatedAtMs, nowMs)
        };
      });
      items.sort(
        (a, b) => Number(b.unread) - Number(a.unread) || a.updatedAtMinutesAgo - b.updatedAtMinutesAgo
      );
      return localizeDemoValue(
        {
          bots: Object.fromEntries(Object.entries(bots).map(([key, bot]) => [key, { ...bot }])),
          items,
          failedBots: [],
          offlineHosts: []
        },
        locale
      );
    },
    async markItem({ uid, seen, unread }) {
      const item = demoItems.find((entry) => entry.uid === uid);
      if (!item) return {};
      if (typeof unread === "number") item.unread = true;
      else if (typeof seen === "number") item.unread = false;
      return {};
    },
    async submitAnswer({ orcaBotId, itemNumber, text }) {
      const index = demoItems.findIndex(
        (item) => item.orcaBotId === orcaBotId && (item.number === Number(itemNumber) || item.uid === String(itemNumber))
      );
      if (index === -1) throw new Error("This item has already been answered");
      demoItems.splice(index, 1);
      void text;
      sequence += 1;
      return { eventId: `e-demo-${sequence}` };
    },
    async fetchAllChats(nowMs = now(), { locale = "en" } = {}) {
      const groups = DEMO_BOTS.map((bot) => {
        const botSessions = Array.from(sessions.values()).filter((session) => session.botId === bot.name && !session.closed);
        const home = botSessions.find((session) => session.isHome) ?? null;
        const subSessions = botSessions.filter((session) => !session.isHome).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        const summarize = (session) => ({
          sessionId: session.sessionId,
          title: session.isHome ? "Home" : session.title,
          isHome: session.isHome,
          live: session.live === "replying" || session.live === "running" ? "replying" : "idle",
          unread: Boolean(session.unread),
          preview: previewOf(session, locale),
          updatedAtMs: session.updatedAtMs,
          updatedLabel: ageLabel(session.updatedAtMs, nowMs)
        });
        const homeChat = home ? summarize(home) : null;
        const subChats = subSessions.map(summarize);
        const unreadCount = (homeChat?.unread ? 1 : 0) + subChats.filter((chat) => chat.unread).length;
        const latestAtMs = Math.max(homeChat?.updatedAtMs ?? 0, subChats[0]?.updatedAtMs ?? 0);
        return {
          groupKey: `local::${bot.orcaBotId}`,
          botId: bot.name,
          orcaBotId: bot.orcaBotId,
          hostId: "local",
          hostName: "local",
          bot: { ...bot },
          homeChat,
          subChats,
          unreadCount,
          latestAtMs
        };
      });
      groups.sort(
        (a, b) => Number(b.unreadCount > 0) - Number(a.unreadCount > 0) || b.latestAtMs - a.latestAtMs
      );
      return localizeDemoValue({ groups, offlineHosts: [] }, locale);
    },
    async fetchChatThread({ sessionId, locale = "en" }) {
      const session = findSession(sessionId);
      if (!session) throw new Error("Thread not found");
      return localizeDemoValue(
        {
          sessionId: session.sessionId,
          fence: 1,
          working: session.live === "replying" || session.live === "running",
          queuedMessageSendSupported: true,
          entries: [
            ...JSON.parse(JSON.stringify(session.entries)),
            ...demoQueuedEntries(session)
          ],
          acknowledgedAt: 0
        },
        locale
      );
    },
    async sendChatMessage({ sessionId, text }) {
      const session = findSession(sessionId);
      if (!session) throw new Error("Thread not found");
      const sentText = String(text ?? "").trim();
      const timestamp = now();
      if (session.live === "replying" || session.live === "running") {
        sequence += 1;
        if (sentText) {
          if (!Array.isArray(session.queuedMessages)) session.queuedMessages = [];
          session.queuedMessages.push({
            messageId: `demo-queued-${sequence}`,
            state: "waiting",
            text: sentText
          });
        }
        session.updatedAtMs = timestamp;
        session.unread = false;
        return { operationId: `demo-op-${sequence}` };
      }
      sequence += 1;
      const userId = `demo-u-${sequence}`;
      const assistantId = `demo-a-${sequence + 1}`;
      if (sentText) {
        session.entries.push({
          id: userId,
          kind: "message",
          role: "user",
          text: sentText,
          visuals: []
        });
      }
      session.entries.push({
        id: assistantId,
        kind: "message",
        role: "assistant",
        text: replyForBot(session.botId),
        visuals: []
      });
      session.updatedAtMs = timestamp;
      session.unread = false;
      return { operationId: `demo-op-${sequence}` };
    },
    async sendQueuedMessage({ sessionId, messageId }) {
      const session = findSession(sessionId);
      if (!session) throw new Error("Thread not found");
      const queued = Array.isArray(session.queuedMessages) ? session.queuedMessages : [];
      const index = queued.findIndex(
        (qm) => qm && qm.messageId === messageId && qm.state !== "withdrawn" && qm.state !== "dispatched"
      );
      if (index === -1) throw new Error("Queued message not found");
      const [moved] = queued.splice(index, 1);
      sequence += 1;
      session.entries.push({
        id: `demo-u-${sequence}`,
        kind: "message",
        role: "user",
        text: moved.text,
        visuals: []
      });
      session.updatedAtMs = now();
      session.unread = false;
      return { operationId: `demo-op-${sequence}` };
    },
    async openHomeChat({ orcaBotId }) {
      const bot = findBotByOrcaId(orcaBotId);
      if (!bot) throw new Error("Bot not found");
      const existing = Array.from(sessions.values()).find(
        (session) => session.botId === bot.name && session.isHome
      );
      if (existing) {
        existing.closed = false;
        return { sessionId: existing.sessionId };
      }
      return { sessionId: createSession(bot, true).sessionId };
    },
    async startBotSubChat({ orcaBotId }) {
      const bot = findBotByOrcaId(orcaBotId);
      if (!bot) throw new Error("Bot not found");
      return { sessionId: createSession(bot, false).sessionId };
    },
    async closeBotSubChat({ sessionId }) {
      const session = findSession(sessionId);
      if (session) session.closed = true;
      return {};
    },
    async markChatSeen({ sessionId }) {
      const session = findSession(sessionId);
      if (session) session.unread = false;
      return {};
    },
    async transcribeVoice() {
      return { text: "" };
    },
    async readChatVisual() {
      throw new Error("Visuals are not loaded in demo mode");
    },
    async readChatAttachment() {
      throw new Error("Attachments are not loaded in demo mode");
    }
  };
}
function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function roundUsd(value) {
  return Math.round(value * 100) / 100;
}
function buildDemoUsage(nowMs = Date.now(), locale = "en") {
  const pattern = [0, 1.4, 3.2, 0.8, 5.1, 2.2, 0.4, 6.3, 1.1, 0, 2.7];
  const days = [];
  const end = new Date(nowMs);
  end.setHours(12, 0, 0, 0);
  for (let offset = 27; offset >= 0; offset -= 1) {
    const date = new Date(end);
    date.setDate(end.getDate() - offset);
    const base = pattern[(offset * 3 + date.getDate()) % pattern.length];
    const claude = roundUsd(base * 0.55);
    const codex = roundUsd(base * 0.3 * (offset % 3 === 0 ? 0.4 : 1));
    const openCode = roundUsd(base * 0.15 * (offset % 4 === 1 ? 1.6 : 1));
    const byProvider = {};
    if (claude > 0) byProvider.Claude = claude;
    if (codex > 0) byProvider.Codex = codex;
    if (openCode > 0) byProvider["OpenCode Go"] = openCode;
    days.push({
      date: dateKey(date),
      totalUsd: roundUsd(claude + codex + openCode),
      byProvider
    });
  }
  const total28dUsd = roundUsd(days.reduce((sum, day) => sum + day.totalUsd, 0));
  const dailyUsage = {
    todayUsd: days[days.length - 1]?.totalUsd ?? 0,
    yesterdayUsd: days[days.length - 2]?.totalUsd ?? 0,
    total28dUsd,
    days
  };
  const recent = (name) => days.slice(-7).map((day) => ({ date: day.date, usd: day.byProvider[name] ?? 0 }));
  const today = (name) => days[days.length - 1]?.byProvider[name] ?? 0;
  const yesterday = (name) => days[days.length - 2]?.byProvider[name] ?? 0;
  const providers = [
    {
      id: "demo-claude",
      name: "Claude",
      source: "orca",
      configured: true,
      error: null,
      plan: "Pro",
      hostName: "demo",
      windows: [
        {
          id: "5h",
          label: "5h window",
          usedPercent: 34,
          resetsAt: nowMs + 2.5 * HOUR,
          windowMinutes: 300
        },
        {
          id: "weekly",
          label: "Weekly",
          usedPercent: 58,
          resetsAt: nowMs + 3 * 24 * HOUR,
          windowMinutes: 7 * 24 * 60
        }
      ],
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      todayUsd: today("Claude"),
      yesterdayUsd: yesterday("Claude"),
      recentDaily: recent("Claude"),
      updatedAt: nowMs
    },
    {
      id: "demo-codex",
      name: "Codex",
      source: "orca",
      configured: true,
      error: null,
      plan: "Plus",
      hostName: "demo",
      windows: [
        {
          id: "weekly",
          label: "Weekly",
          usedPercent: 41,
          resetsAt: nowMs + 2 * 24 * HOUR,
          windowMinutes: 7 * 24 * 60
        }
      ],
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      todayUsd: today("Codex"),
      yesterdayUsd: yesterday("Codex"),
      recentDaily: recent("Codex"),
      updatedAt: nowMs
    },
    {
      id: "demo-opencode-go",
      name: "OpenCode Go",
      source: "orca",
      configured: true,
      error: null,
      plan: demoText("Monthly plan"),
      hostName: "demo",
      windows: [
        {
          id: "5h",
          label: "5h window",
          usedPercent: 22,
          resetsAt: nowMs + 4 * HOUR,
          windowMinutes: 300
        }
      ],
      creditsRemainingUsd: null,
      creditsLimitUsd: null,
      todayUsd: today("OpenCode Go"),
      yesterdayUsd: yesterday("OpenCode Go"),
      recentDaily: recent("OpenCode Go"),
      updatedAt: nowMs
    }
  ];
  return localizeDemoValue(
    { updatedAt: nowMs, indexing: false, pending: false, dailyUsage, providers },
    locale
  );
}
function createDemoUsageCollector({ now = Date.now } = {}) {
  return async function collectDemoUsage({ locale = "en" } = {}) {
    return buildDemoUsage(now(), locale);
  };
}
function createDemoDeferredStore() {
  let items = {};
  return {
    load() {
      return { ...items };
    },
    save(next) {
      items = next && typeof next === "object" ? { ...next } : {};
    }
  };
}
function createDemoPushCoordinator() {
  const pair = generateVapidKeyPair();
  const endpoints = /* @__PURE__ */ new Set();
  return {
    publicKey: () => pair.publicKeyB64,
    async subscribe(rawData) {
      const endpoint = typeof rawData?.endpoint === "string" ? rawData.endpoint.trim() : "";
      if (!endpoint) throw new Error("Invalid subscription data");
      endpoints.add(endpoint);
    },
    unsubscribe(rawData) {
      if (typeof rawData?.endpoint === "string") endpoints.delete(rawData.endpoint);
    },
    isSubscribed(rawData) {
      return typeof rawData?.endpoint === "string" && endpoints.has(rawData.endpoint);
    },
    async sendTest() {
      return { status: 400, ok: false, error: "Test notifications are not sent in demo mode" };
    },
    async scanOnce() {
    },
    async markHandled() {
    }
  };
}

// server/index.mjs
import { execFileSync } from "node:child_process";
import { createHash as createHash4 } from "node:crypto";
import {
  chmodSync,
  closeSync,
  existsSync as existsSync4,
  mkdirSync,
  openSync,
  readFileSync as readFileSync3,
  readSync,
  realpathSync as realpathSync2,
  renameSync,
  statSync as statSync2,
  writeFileSync
} from "node:fs";
import { createServer } from "node:http";
import { homedir as homedir7 } from "node:os";
import { basename as basename2, dirname as dirname3, extname as extname2, join as join7, resolve, sep as sep3 } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { brotliCompress, constants as zlibConstants, gzip } from "node:zlib";

// server/linkIcons.mjs
import { isIP as isIP2 } from "node:net";
var MAX_ICON_BYTES = 256 * 1024;
var MAX_PAGE_BYTES = 128 * 1024;
var MAX_REDIRECTS = 3;
var MAX_LINK_ICON_CANDIDATES = 3;
var DEFAULT_TIMEOUT_MS = 4e3;
var HIT_TTL_MS = 6 * 60 * 60 * 1e3;
var MISS_TTL_MS = 10 * 60 * 1e3;
var MAX_CACHE_ENTRIES = 64;
var FETCH_USER_AGENT = "OrcaBotChat/0.2 (link icon)";
var TENANT_BASE_HOSTS = ["slack.com", "notion.site"];
var IMAGE_CONTENT_TYPES = /* @__PURE__ */ new Map([
  ["image/png", "image/png"],
  ["image/jpeg", "image/jpeg"],
  ["image/gif", "image/gif"],
  ["image/webp", "image/webp"],
  ["image/avif", "image/avif"],
  ["image/bmp", "image/bmp"],
  ["image/svg+xml", "image/svg+xml"],
  ["image/x-icon", "image/x-icon"],
  ["image/vnd.microsoft.icon", "image/x-icon"],
  ["image/ico", "image/x-icon"],
  ["image/icon", "image/x-icon"]
]);
function normalizeHostname(hostname3) {
  let host = String(hostname3 || "").trim().toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  return host.replace(/\.+$/, "");
}
function isBlockedIconHost(hostname3) {
  const host = normalizeHostname(hostname3);
  if (!host) return true;
  if (isIP2(host) !== 0) return true;
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.endsWith(".ts.net") || host.endsWith(".local")) return true;
  if (!host.includes(".")) return true;
  return false;
}
function canonicalIconHost(hostname3) {
  const host = normalizeHostname(hostname3);
  for (const base of TENANT_BASE_HOSTS) {
    if (host === base || host.endsWith(`.${base}`)) return base;
  }
  return host;
}
function parseLinkIconTarget(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (isBlockedIconHost(parsed.hostname)) return null;
  const host = canonicalIconHost(parsed.hostname);
  if (isBlockedIconHost(host)) return null;
  return { host, pageUrl: `https://${host}/` };
}
function decodeHtmlEntities(value) {
  return value.replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
    const code = Number.parseInt(hex, 16);
    return Number.isFinite(code) && code > 0 && code <= 1114111 ? String.fromCodePoint(code) : "";
  }).replace(/&#(\d+);/g, (_, dec) => {
    const code = Number.parseInt(dec, 10);
    return Number.isFinite(code) && code > 0 && code <= 1114111 ? String.fromCodePoint(code) : "";
  }).replace(/&amp;/gi, "&");
}
function readHtmlAttributes(tag) {
  const attrs = {};
  const attrRegex = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match;
  while (match = attrRegex.exec(tag)) {
    attrs[match[1].toLowerCase()] = decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}
function extractIconCandidates(html, pageUrl) {
  const iconUrls = [];
  const touchUrls = [];
  const seen = /* @__PURE__ */ new Set();
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = readHtmlAttributes(match[0]);
    const rels = (attrs.rel || "").toLowerCase().split(/\s+/).filter(Boolean);
    const isIcon = rels.includes("icon");
    const isTouch = rels.includes("apple-touch-icon") || rels.includes("apple-touch-icon-precomposed");
    if (!isIcon && !isTouch || !attrs.href) continue;
    let resolved;
    try {
      resolved = new URL(attrs.href.trim(), pageUrl);
    } catch {
      continue;
    }
    if (resolved.protocol !== "https:" || isBlockedIconHost(resolved.hostname)) continue;
    const href = resolved.href;
    if (seen.has(href)) continue;
    seen.add(href);
    if (isIcon) iconUrls.push(href);
    else touchUrls.push(href);
  }
  return [...iconUrls, ...touchUrls];
}
async function readLimited(response, maxBytes, { truncate = false } = {}) {
  if (!truncate) {
    const lengthHeader = response.headers.get("content-length");
    if (lengthHeader !== null) {
      const declared = Number(lengthHeader);
      if (Number.isFinite(declared) && declared > maxBytes) return null;
    }
  }
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const remaining = maxBytes - total;
      if (value.byteLength > remaining) {
        if (truncate) {
          if (remaining > 0) {
            chunks.push(Buffer.from(value.subarray(0, remaining)));
            total += remaining;
          }
          await reader.cancel().catch(() => {
          });
          break;
        }
        await reader.cancel().catch(() => {
        });
        return null;
      }
      total += value.byteLength;
      chunks.push(Buffer.from(value));
    }
  } catch {
    return null;
  }
  return Buffer.concat(chunks, total);
}
async function fetchWithRedirects(fetchImpl, startUrl, { accept, maxBytes, signal, truncate = false }) {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (signal?.aborted) return null;
    let parsed;
    try {
      parsed = new URL(current);
    } catch {
      return null;
    }
    if (parsed.protocol !== "https:" || isBlockedIconHost(parsed.hostname)) return null;
    let response;
    try {
      response = await fetchImpl(current, {
        redirect: "manual",
        signal,
        headers: { accept, "user-agent": FETCH_USER_AGENT }
      });
    } catch {
      return null;
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {
      });
      if (!location || hop === MAX_REDIRECTS) return null;
      let next;
      try {
        next = new URL(location, current);
      } catch {
        return null;
      }
      if (next.protocol !== "https:" || isBlockedIconHost(next.hostname)) return null;
      current = next.href;
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {
      });
      return null;
    }
    const body = await readLimited(response, maxBytes, { truncate });
    if (!body) return null;
    return { response, body, finalUrl: current };
  }
  return null;
}
async function discoverIconCandidates(host, fetchImpl, signal) {
  const fallbackUrl = `https://${host}/favicon.ico`;
  const page = await fetchWithRedirects(fetchImpl, `https://${host}/`, {
    accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
    maxBytes: MAX_PAGE_BYTES,
    signal,
    truncate: true
  });
  if (!page) return [fallbackUrl];
  const mime = (page.response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (mime !== "text/html" && mime !== "application/xhtml+xml") return [fallbackUrl];
  const fromPage = extractIconCandidates(page.body.toString("utf8"), page.finalUrl).slice(
    0,
    MAX_LINK_ICON_CANDIDATES
  );
  const candidates = fromPage.filter((url) => url !== fallbackUrl);
  candidates.push(fallbackUrl);
  return candidates;
}
async function fetchIconForHost(host, { fetchImpl, signal, maxIconBytes }) {
  const candidates = await discoverIconCandidates(host, fetchImpl, signal);
  for (const candidate of candidates) {
    const result2 = await fetchWithRedirects(fetchImpl, candidate, {
      accept: "image/avif,image/webp,image/png,image/svg+xml,image/*,*/*;q=0.5",
      maxBytes: maxIconBytes,
      signal
    });
    if (!result2) continue;
    const rawType = (result2.response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const contentType = IMAGE_CONTENT_TYPES.get(rawType);
    if (!contentType) continue;
    return { data: result2.body, contentType };
  }
  return null;
}
function createLinkIconLoader({
  fetchImpl = globalThis.fetch,
  now = Date.now,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxIconBytes = MAX_ICON_BYTES
} = {}) {
  const cache = /* @__PURE__ */ new Map();
  const inFlight = /* @__PURE__ */ new Map();
  function remember(host, icon) {
    const entry = { icon, expiresAt: now() + (icon ? HIT_TTL_MS : MISS_TTL_MS) };
    if (cache.has(host)) {
      cache.delete(host);
    } else if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest !== void 0) cache.delete(oldest);
    }
    cache.set(host, entry);
  }
  async function getIcon(rawUrl) {
    const target = parseLinkIconTarget(rawUrl);
    if (!target) return null;
    const cached = cache.get(target.host);
    if (cached) {
      if (cached.expiresAt > now()) {
        cache.delete(target.host);
        cache.set(target.host, cached);
        return cached.icon;
      }
      cache.delete(target.host);
    }
    const pending = inFlight.get(target.host);
    if (pending) return pending;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const promise = (async () => {
      try {
        return await fetchIconForHost(target.host, {
          fetchImpl,
          signal: controller.signal,
          maxIconBytes
        });
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    })().then((icon) => {
      remember(target.host, icon);
      return icon;
    }).finally(() => {
      inFlight.delete(target.host);
    });
    inFlight.set(target.host, promise);
    return promise;
  }
  return { getIcon };
}

// server/orcaRpc.mjs
var import_tweetnacl = __toESM(require_nacl_fast(), 1);
import { createHash as createHash3, randomUUID } from "node:crypto";
import { existsSync, readFileSync as readFileSync2, realpathSync, statSync } from "node:fs";
import { homedir as homedir2, hostname } from "node:os";
import { basename, extname, join as join2, sep } from "node:path";

// node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);
var wrapper_default = import_websocket.default;

// server/orcaRpc.mjs
var IMAGE_ATTACHMENT_EXTS = /* @__PURE__ */ new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".svg",
  ".webp",
  ".bmp",
  ".ico"
]);
var MIME_TO_IMAGE_EXT = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
  "image/webp": ".webp",
  "image/bmp": ".bmp",
  "image/x-icon": ".ico"
};
var ATTACHMENT_CHUNK_BYTES = 262144;
var MAX_SINGLE_ATTACHMENT_BYTES = 20 * 1024 * 1024;
var BOTS_ITEM_COMMENT_ATTACHMENTS_CAPABILITY = "bots.item-comment-attachments.v1";
var BOTS_ITEM_ATTACHMENT_STAGING_CAPABILITY = "bots.item-attachment-staging.v1";
function formatOrcaPathMention(filePath) {
  const p = String(filePath);
  if (!/[\s@]/.test(p) && !/^["']/.test(p)) return `@${p}`;
  if (p.includes('"')) {
    return p.includes("'") ? `@"${p.replace(/"/g, '\\"')}"` : `@'${p}'`;
  }
  return `@"${p}"`;
}
function appendOrcaPathMentions(text, paths) {
  const lines = paths.map(formatOrcaPathMention).join("\n");
  if (!lines) return text;
  const trimmed = String(text || "").trimEnd();
  return trimmed ? `${trimmed}
${lines}` : lines;
}
function normalizeUploadFileName(rawName, rawMimeType) {
  const cleanedBase = basename(String(rawName || "attachment").replace(/\\/g, "/")).replace(/[\x00-\x1f/\\]/g, "_").trim();
  let safeName = cleanedBase || "attachment";
  if (safeName === "." || safeName === "..") safeName = "attachment";
  if (safeName.length > 180) {
    const ext = extname(safeName);
    safeName = `${safeName.slice(0, 180 - ext.length)}${ext}`;
  }
  const mime = String(rawMimeType || "").split(";")[0].trim().toLowerCase();
  const currentExt = extname(safeName).toLowerCase();
  if (mime.startsWith("image/") && !IMAGE_ATTACHMENT_EXTS.has(currentExt)) {
    const fallbackExt = MIME_TO_IMAGE_EXT[mime] || ".png";
    safeName = `${safeName}${fallbackExt}`;
  }
  return safeName;
}
var QUEUED_MESSAGES_RUNTIME_CAPABILITY = "agent-session.queued-messages.v2";
var SESSION_CAPABILITIES = [
  "agent-session.structured.v1",
  "agent-session.structured.claude.v1",
  "agent-session.structured.registered-agents.v1",
  "agent-session.current-requests.v1",
  "agent-session.snapshot-catch-up.v1",
  "agent-session.account-usage.phone.v1",
  "agent-session.accepted-send.v1",
  "agent-session.turn-item.v1",
  QUEUED_MESSAGES_RUNTIME_CAPABILITY,
  "agent-session.queue-batch-live.v1",
  "agent-session.attachments.v1",
  "agent-session.attachments.phone.v1"
];
var PROVIDER_DISPLAY_NAMES = {
  claude: "Claude",
  codex: "Codex",
  openai: "OpenAI",
  gemini: "Gemini",
  antigravity: "Antigravity",
  opencode: "OpenCode",
  "opencode-go": "OpenCode Go",
  opencodego: "OpenCode Go",
  grok: "Grok",
  cursor: "Cursor",
  copilot: "GitHub Copilot",
  deepseek: "DeepSeek"
};
function stripOrcaSystemEnvelope(rawText) {
  let s = String(rawText ?? "");
  const urMatch = s.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
  if (urMatch) {
    s = urMatch[1];
  }
  s = s.replace(/────+\s*From:[\s\S]*?────+\s*/g, "");
  s = s.replace(/\[(?:Payload|Reply|Agent mail\.)[\s\S]*?\]/g, "");
  s = s.replace(/\[(?:Orca|Your MEMORY\.md|Your memory\/)[^\]]*\][^\n]*\n(?:(?:Added:|Changed:)[^\n]*\n)*<<<[\s\S]*?>>>\s*/g, "");
  s = s.replace(/\[Your SOUL\.md was updated[^\]]*\][\s\S]*?(?=\[Orca:|\n\n[^\n#<-\s]|$)/g, "");
  s = s.replace(/^\[(?:Orca|Your memory\/)[^\]]*\][^\n]*$/gm, "");
  return s.trim();
}
function summarizeChatPreview(raw) {
  const cleaned = stripOrcaSystemEnvelope(raw).replace(/^Subject:\s*[^\n]+\n+/i, "").replace(/\s+/g, " ").trim();
  if (!cleaned || cleaned === "NO_REPLY") return "";
  return cleaned.length > 90 ? `${cleaned.slice(0, 90)}\u2026` : cleaned;
}
function shouldIncludeSubChatInTree(treeEntry, recentlyOpenedSet) {
  if (!treeEntry || treeEntry.closed) return false;
  if (treeEntry.origin === "home" || treeEntry.origin === "automation") return false;
  if (treeEntry.tab === true) return true;
  if (recentlyOpenedSet instanceof Set && treeEntry.chatId && recentlyOpenedSet.has(treeEntry.chatId)) {
    return true;
  }
  return false;
}
function paneKeyForSession(sessionId) {
  const id = String(sessionId ?? "");
  const hex = createHash3("sha256").update(id, "utf8").digest("hex").slice(0, 32);
  const uuidLike = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  return `structured-agent-session-${id}:${uuidLike}`;
}
function latestEffectiveAssistantObservedAt(items) {
  if (!Array.isArray(items)) return null;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const body = items[i]?.body;
    if (!body || body.kind !== "message" || body.role !== "assistant") continue;
    const blocks = Array.isArray(body.blocks) ? body.blocks : [];
    const hasImage = blocks.some((b) => b && b.type === "image-ref");
    const text = blocks.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n").trim();
    if (!hasImage && (!text || text === "NO_REPLY")) continue;
    const observedAt = Number(items[i]?.observedAt);
    return Number.isFinite(observedAt) && observedAt > 0 ? observedAt : null;
  }
  return null;
}
function shouldMarkChatUnread(tc, lc, live) {
  if (!tc?.unread) return false;
  if (live && live !== "idle") return false;
  if (lc && typeof lc === "object") {
    const said = summarizeChatPreview(lc.lastSaid ?? "");
    if (!said) return false;
    const asked = summarizeChatPreview(lc.lastAsked ?? "");
    const preview2 = summarizeChatPreview(tc.preview ?? "");
    if (asked && preview2 && preview2 === asked && preview2 !== said) return false;
    return true;
  }
  const preview = summarizeChatPreview(tc.preview ?? "");
  return Boolean(preview);
}
function hasUnreadAssistantReplyInTail(items) {
  if (!Array.isArray(items) || items.length === 0) return false;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const body = items[i]?.body;
    if (!body || body.kind !== "message") continue;
    if (body.role === "user") return false;
    if (body.role === "assistant") {
      const blocks = Array.isArray(body.blocks) ? body.blocks : [];
      if (blocks.some((b) => b && b.type === "image-ref")) return true;
      const text = blocks.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n").trim();
      return Boolean(text && text !== "NO_REPLY");
    }
  }
  return false;
}
var BOT_TONE_CLASSES2 = [
  "bot-tone-slate",
  "bot-tone-amber",
  "bot-tone-stone",
  "bot-tone-teal",
  "bot-tone-ink",
  "bot-tone-olive"
];
function botMonogram2(name) {
  const chars = Array.from(String(name ?? "").trim());
  return chars.length > 0 ? chars.slice(0, 2).join("") : "?";
}
function botToneClass2(name) {
  let hash = 0;
  for (const ch of String(name ?? "")) {
    hash = Math.imul(hash, 31) + (ch.codePointAt(0) ?? 0) >>> 0;
  }
  return BOT_TONE_CLASSES2[hash % BOT_TONE_CLASSES2.length];
}
function parseEventNumber(eventId) {
  if (typeof eventId !== "string" || !eventId.startsWith("e")) return 0;
  const n = Number.parseInt(eventId.slice(1), 10);
  return Number.isFinite(n) ? n : 0;
}
function computeItemUnread(item, bot) {
  const othersEv = parseEventNumber(item.othersLastEventId || item.lastEventId);
  const marks = bot.itemActivityMarks && typeof bot.itemActivityMarks === "object" ? bot.itemActivityMarks : {};
  const mark = marks[item.uid];
  if (mark && typeof mark === "object") {
    const unreadAt = typeof mark.unread === "number" ? mark.unread : 0;
    const seenAt = typeof mark.seen === "number" ? mark.seen : 0;
    if (unreadAt > 0 && unreadAt >= seenAt && othersEv <= Math.max(unreadAt, othersEv)) {
      if (seenAt < othersEv || unreadAt >= seenAt) return true;
    }
    if (seenAt >= othersEv && unreadAt < seenAt) return false;
  }
  const botSeen = typeof bot.itemsSeen === "number" ? bot.itemsSeen : 0;
  return othersEv > botSeen;
}
function splitOptionLabel(rawLabel, explicitDetail) {
  if (explicitDetail) {
    return { label: rawLabel, detail: explicitDetail, rawLabel };
  }
  const sepIndex = rawLabel.indexOf("\uFF5C");
  if (sepIndex > 0) {
    return {
      label: rawLabel.slice(0, sepIndex).trim(),
      detail: rawLabel.slice(sepIndex + 1).trim(),
      rawLabel
    };
  }
  return { label: rawLabel, rawLabel };
}
function extractMarkdownLinks(text) {
  if (!text) return [];
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  const mdRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  for (const match of text.matchAll(mdRegex)) {
    const label = match[1].trim();
    const url = match[2].trim();
    if (!seen.has(url)) {
      seen.add(url);
      found.push({ label, url });
    }
  }
  const bareRegex = /(?<!\()(https?:\/\/[^\s)\]>]+)/g;
  for (const match of text.matchAll(bareRegex)) {
    const url = match[1].replace(/[\u3002\u3001.,]+$/, "");
    if (!seen.has(url)) {
      seen.add(url);
      found.push({
        label: "Open link",
        url
      });
    }
  }
  return found;
}
function collectItemLinkTexts(raw) {
  const question = raw?.question ?? null;
  const decisions = Array.isArray(question?.decisions) ? question.decisions : [];
  const commentTexts = [];
  const pushComment = (comment) => {
    if (typeof comment === "string") {
      commentTexts.push(comment);
    } else if (comment && typeof comment === "object") {
      if (typeof comment.text === "string") commentTexts.push(comment.text);
      if (typeof comment.body === "string") commentTexts.push(comment.body);
    }
  };
  pushComment(raw?.comment);
  if (Array.isArray(raw?.comments)) {
    for (const comment of raw.comments) pushComment(comment);
  }
  return [
    question?.text,
    question?.gist,
    raw?.description,
    typeof raw?.waitingAsk === "string" ? raw.waitingAsk : raw?.waitingAsk?.text,
    raw?.wait?.text,
    raw?.closeNote,
    ...commentTexts,
    ...decisions.map((decision) => decision?.question)
  ].filter((text) => typeof text === "string" && text.trim());
}
function extractItemLinks(raw) {
  return extractMarkdownLinks(collectItemLinkTexts(raw).join("\n"));
}
function cleanContextBody(rawText) {
  if (!rawText) return { summary: "", fullContext: "" };
  const lines = rawText.split("\n").filter((line) => !/^\s*-\s+.+\(recommended\)/i.test(line));
  const cleaned = lines.join("\n").replace(/\*\*(.+?)\*\*/g, "$1").trim();
  const paragraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const summary = paragraphs[0] ?? cleaned.slice(0, 140);
  return { summary, fullContext: cleaned };
}
function formatRelativeAge(updatedAtMs, nowMs = Date.now()) {
  const diffMin = Math.max(0, Math.round((nowMs - updatedAtMs) / 6e4));
  if (diffMin < 1) return { minutes: 0, label: "Just now" };
  if (diffMin < 60) return { minutes: diffMin, label: `${diffMin}m ago` };
  const hours = Math.round(diffMin / 60);
  if (hours < 24) return { minutes: diffMin, label: `${hours}h ago` };
  const days = Math.round(hours / 24);
  return { minutes: diffMin, label: days === 1 ? "Yesterday" : `${days}d ago` };
}
function resolveSafeBotAvatar(botsRootDir, folder) {
  if (!botsRootDir || typeof folder !== "string") return null;
  if (!/^[a-zA-Z0-9._-]+$/.test(folder) || folder === "." || folder === "..") return null;
  if (!existsSync(botsRootDir)) return null;
  try {
    const realRoot = realpathSync(botsRootDir);
    const candidate = join2(realRoot, folder, "avatar.png");
    if (!existsSync(candidate)) return null;
    const realFile = realpathSync(candidate);
    if (!realFile.startsWith(realRoot + sep) || !statSync(realFile).isFile()) return null;
    return realFile;
  } catch {
    return null;
  }
}
var PairingRequiredError = class extends Error {
  constructor() {
    super("Not connected to Orca");
    this.name = "PairingRequiredError";
    this.code = "PAIRING_REQUIRED";
  }
};
function failureError(message, reason) {
  const err = new Error(message);
  err.reason = reason;
  return err;
}
var OrcaPairedRpcClient = class {
  constructor(pairingFilePath, options = {}) {
    this.pairingFilePath = pairingFilePath;
    this.directOffer = options.offer ?? null;
    this.hostId = options.hostId ?? "local";
    this.hostName = options.hostName ?? "local";
    this.isLocal = options.isLocal ?? this.hostId === "local";
    this.connectTimeoutMs = options.connectTimeoutMs ?? (this.isLocal ? 5e3 : 2500);
    this.botsRootDir = this.isLocal ? options.botsRootDir ?? join2(homedir2(), ".orca", "bots") : null;
    this.recentlyOpenedTabs = /* @__PURE__ */ new Map();
  }
  readPairing() {
    const raw = this.directOffer ?? JSON.parse(readFileSync2(this.pairingFilePath, "utf8"));
    if (!raw?.endpoint || !raw?.publicKeyB64 || !raw?.deviceToken) {
      throw new Error("The pairing file is incomplete");
    }
    return raw;
  }
  async withSession(fn) {
    const offer = this.readPairing();
    const clientKeys = import_tweetnacl.default.box.keyPair();
    const NativeU8 = clientKeys.publicKey.constructor;
    const toNativeU8 = (src) => {
      const out = new NativeU8(src.length);
      out.set(src);
      return out;
    };
    const serverPub = toNativeU8(Buffer.from(offer.publicKeyB64, "base64"));
    const sharedKey = import_tweetnacl.default.box.before(serverPub, clientKeys.secretKey);
    const encrypt = (txt) => {
      const nonce = import_tweetnacl.default.randomBytes(24);
      const plainBytes = toNativeU8(Buffer.from(txt, "utf8"));
      const box = import_tweetnacl.default.box.after(plainBytes, nonce, sharedKey);
      const out = new NativeU8(24 + box.length);
      out.set(nonce, 0);
      out.set(box, 24);
      return Buffer.from(out).toString("base64");
    };
    const decrypt = (b64) => {
      const raw = Buffer.from(b64, "base64");
      if (raw.length < 40) return null;
      const plain = import_tweetnacl.default.box.open.after(
        toNativeU8(raw.subarray(24)),
        toNativeU8(raw.subarray(0, 24)),
        sharedKey
      );
      return plain ? Buffer.from(plain).toString("utf8") : null;
    };
    const timeoutMs = this.connectTimeoutMs;
    const ws = new wrapper_default(offer.endpoint);
    try {
      await new Promise((resolve2, reject) => {
        const t = setTimeout(() => reject(failureError("The Orca WebSocket connection timed out", "timeout")), timeoutMs);
        ws.once("open", () => {
          clearTimeout(t);
          resolve2();
        });
        ws.once("error", (err) => {
          clearTimeout(t);
          reject(err);
        });
      });
      ws.send(JSON.stringify({
        type: "e2ee_hello",
        publicKeyB64: Buffer.from(clientKeys.publicKey).toString("base64")
      }));
      const ready = await new Promise((resolve2, reject) => {
        const t = setTimeout(() => reject(failureError("Orca did not return e2ee_ready", "timeout")), timeoutMs);
        ws.once("message", (d) => {
          clearTimeout(t);
          try {
            resolve2(JSON.parse(d.toString()));
          } catch (e) {
            reject(e);
          }
        });
      });
      if (ready?.type !== "e2ee_ready") {
        throw new Error("The Orca E2EE handshake failed");
      }
      ws.send(
        encrypt(
          JSON.stringify({
            type: "e2ee_auth",
            deviceToken: offer.deviceToken,
            clientCapabilities: SESSION_CAPABILITIES
          })
        )
      );
      const authRaw = await new Promise((resolve2, reject) => {
        const t = setTimeout(() => reject(failureError("Orca did not return e2ee_authenticated", "timeout")), timeoutMs);
        ws.once("message", (d) => {
          clearTimeout(t);
          resolve2(d.toString());
        });
      });
      const authPlain = decrypt(authRaw);
      const authMsg = authPlain ? JSON.parse(authPlain) : null;
      if (authMsg?.type !== "e2ee_authenticated") {
        throw failureError("Orca rejected the pairing authentication", "rejected");
      }
      let seq = 0;
      const pending = /* @__PURE__ */ new Map();
      ws.on("message", (d) => {
        const txt = decrypt(d.toString());
        if (!txt) return;
        let msg;
        try {
          msg = JSON.parse(txt);
        } catch {
          return;
        }
        if (msg.id && pending.has(msg.id)) {
          const entry = pending.get(msg.id);
          pending.delete(msg.id);
          clearTimeout(entry.timer);
          entry.resolve(msg);
        }
      });
      const call = (method, params = {}) => new Promise((resolve2, reject) => {
        const id = `inbox-${Date.now()}-${++seq}`;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(failureError(`${method} timed out`, "timeout"));
        }, 1e4);
        pending.set(id, { resolve: resolve2, timer });
        ws.send(encrypt(JSON.stringify({ id, deviceToken: offer.deviceToken, method, params })));
      });
      return await fn(call);
    } finally {
      try {
        ws.close();
      } catch {
      }
    }
  }
  async fetchAllInbox(nowMs = Date.now()) {
    return this.withSession(async (call) => {
      const botsResp = await call("bots.list", {});
      if (!botsResp.ok) {
        throw new Error(botsResp.error?.message || "Could not load the bot list");
      }
      await this.enableSessionCaps(call);
      const bots = botsResp.result?.bots ?? [];
      const botProfiles = {};
      const items = [];
      const failedBots = [];
      const imagePathsByUid = /* @__PURE__ */ new Map();
      const avatarPathsByBot = /* @__PURE__ */ new Map();
      const remoteAvatarBots = /* @__PURE__ */ new Map();
      await Promise.all(
        bots.map(async (bot) => {
          const profile = this.buildBotProfile(bot, avatarPathsByBot, remoteAvatarBots);
          botProfiles[bot.name] = profile;
          let listResp;
          try {
            listResp = await call("bots.items.owner.list", {
              botId: bot.id,
              summary: false,
              closedLimit: 5
            });
          } catch {
            failedBots.push(bot.name);
            return;
          }
          if (!listResp?.ok) {
            failedBots.push(bot.name);
            return;
          }
          for (const raw of listResp.result?.items ?? []) {
            if (raw.status !== "needs_you") continue;
            const q = raw.question ?? null;
            const decisions = Array.isArray(q?.decisions) ? q.decisions.map((d) => ({
              question: d.question,
              options: (d.replies ?? []).map((r) => splitOptionLabel(r.label, r.detail))
            })) : [];
            const mainQuestion = decisions.length === 1 ? decisions[0].question : decisions.length > 1 ? `${decisions[0].question} \xB7 +${decisions.length - 1} more` : q?.gist || raw.title;
            const { summary, fullContext } = cleanContextBody(q?.text || raw.description || "");
            const extractedLinks = extractItemLinks(raw);
            for (const l of raw.links ?? []) {
              if (l.kind === "url" && typeof l.ref === "string" && !extractedLinks.some((e) => e.url === l.ref)) {
                extractedLinks.push({ label: "Open link", url: l.ref });
              }
            }
            const rawImages = Array.isArray(q?.images) ? q.images : [];
            if (rawImages.length > 0) {
              imagePathsByUid.set(
                raw.uid,
                rawImages.map((img) => ({
                  path: img.path,
                  name: img.name || "image.png",
                  ...this.isLocal ? {} : { hostId: this.hostId, worktree: `folder:${bot.folderWorkspaceId}` }
                }))
              );
            }
            const age = formatRelativeAge(raw.lastActivityAt || raw.updatedAt || nowMs, nowMs);
            const othersEvNum = parseEventNumber(raw.othersLastEventId || raw.lastEventId);
            const snoozedUntilRaw = Number(raw.snoozedUntil);
            const snoozedUntil = Number.isFinite(snoozedUntilRaw) ? snoozedUntilRaw : 0;
            const baseProject = raw.chat?.title && raw.chat.title !== "Home" ? raw.chat.title : profile.role;
            const projectLabel = this.isLocal ? baseProject : `${this.hostName} \xB7 ${baseProject}`;
            items.push({
              uid: raw.uid,
              number: raw.number,
              botId: bot.name,
              orcaBotId: bot.id,
              hostId: this.hostId,
              hostName: this.hostName,
              project: projectLabel,
              title: raw.title,
              questionId: q?.eventId ?? "",
              othersEventNum: othersEvNum,
              snoozedUntil,
              question: mainQuestion,
              decisions,
              summary: q?.gist && q.gist.length > 12 ? q.gist : summary,
              fullContext,
              options: decisions[0]?.options ?? [],
              links: extractedLinks,
              images: rawImages.map((img, idx) => ({
                name: img.name || `Attached image ${idx + 1}`,
                url: `./api/items/${encodeURIComponent(raw.uid)}/images/${idx}`
              })),
              updatedAtMinutesAgo: age.minutes,
              updatedLabel: age.label,
              unread: computeItemUnread(raw, bot),
              status: "needs_you"
            });
          }
        })
      );
      if (bots.length > 0 && failedBots.length === bots.length) {
        throw new Error("Could not load the Needs You list from the bots");
      }
      const botOrder = new Map(bots.map((b, idx) => [b.name, idx]));
      failedBots.sort((a, b) => (botOrder.get(a) ?? 999) - (botOrder.get(b) ?? 999));
      items.sort(
        (a, b) => Number(b.unread) - Number(a.unread) || a.updatedAtMinutesAgo - b.updatedAtMinutesAgo
      );
      return {
        bots: botProfiles,
        items,
        failedBots,
        offlineHosts: [],
        imagePathsByUid,
        avatarPathsByBot,
        remoteAvatarBots
      };
    });
  }
  async readBotAvatar(orcaBotId) {
    return this.withSession(async (call) => {
      const resp = await call("bots.avatar.read", { botId: orcaBotId });
      if (!resp?.ok || typeof resp.result?.png !== "string" || !resp.result.png) {
        return null;
      }
      return Buffer.from(resp.result.png, "base64");
    });
  }
  async readImage({ worktree, path }) {
    return this.withSession(async (call) => {
      const resp = await call("files.readChatImage", { worktree, path });
      if (!resp?.ok) {
        throw new Error(resp?.error?.message || "Could not load the image");
      }
      return { data: Buffer.from(resp.result.content, "base64"), type: resp.result.mimeType };
    });
  }
  async markItem({ orcaBotId, uid, seen, unread }) {
    return this.withSession(async (call) => {
      const markObj = {};
      if (typeof seen === "number" && seen > 0) markObj.seen = seen;
      if (typeof unread === "number" && unread > 0) markObj.unread = unread;
      const resp = await call("bots.items.owner.mark", {
        botId: orcaBotId,
        marks: { [uid]: markObj }
      });
      if (!resp.ok) {
        throw failureError(resp.error?.message || "Could not update the read state", "rejected");
      }
      return resp.result;
    });
  }
  async submitAnswer({
    orcaBotId,
    itemNumber,
    text,
    questionId,
    requestId,
    attachments = []
  }) {
    return this.withSession(async (call) => {
      const list = Array.isArray(attachments) ? attachments : [];
      let finalText = text;
      let imagePaths = null;
      if (list.length > 0) {
        const capabilities = await this.readHostCapabilities(call);
        const acceptsImages = capabilities.includes(BOTS_ITEM_COMMENT_ATTACHMENTS_CAPABILITY);
        const usesItemStaging = acceptsImages && capabilities.includes(BOTS_ITEM_ATTACHMENT_STAGING_CAPABILITY);
        const uploadTarget = usesItemStaging ? { item: String(itemNumber) } : { sessionId: await this.resolveItemChatId(call, orcaBotId, itemNumber) };
        const uploaded = [];
        for (const attachment of list) {
          uploaded.push(await this.uploadAttachment(call, uploadTarget, attachment));
        }
        const paths = uploaded.map((item) => item.path);
        if (acceptsImages) {
          imagePaths = paths;
        } else {
          finalText = appendOrcaPathMentions(text, paths);
        }
      }
      const resp = await call("bots.items.owner.comment", {
        botId: orcaBotId,
        item: String(itemNumber),
        text: finalText,
        requestId,
        ...questionId ? { questionId } : {},
        ...imagePaths && imagePaths.length > 0 ? { images: imagePaths } : {}
      });
      if (!resp.ok) {
        throw failureError(resp.error?.message || "Could not send the reply to Orca", "rejected");
      }
      return resp.result;
    });
  }
  async readHostCapabilities(call) {
    const resp = await call("status.get", {}).catch(() => null);
    if (!resp?.ok || !Array.isArray(resp.result?.capabilities)) return [];
    return resp.result.capabilities.filter((cap) => typeof cap === "string");
  }
  async resolveItemChatId(call, orcaBotId, itemNumber) {
    const resp = await call("bots.items.owner.show", {
      botId: orcaBotId,
      item: String(itemNumber)
    });
    const chatId = resp?.ok ? resp.result?.item?.chat?.id : null;
    if (typeof chatId !== "string" || !chatId) {
      throw new Error(resp?.error?.message || "Could not load the chat for this item");
    }
    return chatId;
  }
  async enableSessionCaps(call) {
    await call("runtime.clientCapabilities.update", {
      clientCapabilities: SESSION_CAPABILITIES
    }).catch(() => {
    });
  }
  buildBotProfile(bot, avatarPathsByBot, remoteAvatarBots) {
    const name = String(bot.name ?? bot.id ?? "?");
    const meta = {
      role: "Bot",
      monogram: botMonogram2(name),
      toneClass: botToneClass2(name)
    };
    const avatarPath = resolveSafeBotAvatar(this.botsRootDir, bot.folder);
    const rev = String(bot.avatarRevision ?? 1);
    let avatarUrl;
    if (avatarPath) {
      avatarPathsByBot?.set(bot.name, avatarPath);
      avatarUrl = `./api/bots/${encodeURIComponent(bot.name)}/avatar?rev=${encodeURIComponent(rev)}`;
    } else if (typeof bot.avatar === "string" && bot.avatar.startsWith("upload:")) {
      remoteAvatarBots?.set(bot.name, {
        hostId: this.hostId,
        orcaBotId: bot.id,
        rev
      });
      avatarUrl = `./api/bots/${encodeURIComponent(bot.name)}/avatar?rev=${encodeURIComponent(rev)}`;
    }
    return {
      id: bot.name,
      orcaBotId: bot.id,
      hostId: this.hostId,
      hostName: this.hostName,
      name: bot.name,
      ...meta,
      ...avatarUrl ? { avatarUrl } : {}
    };
  }
  async readActivityMarks(call) {
    const uiResp = await call("ui.get", {}).catch(() => null);
    const ui = uiResp?.ok ? uiResp.result?.ui : null;
    if (ui && ui.acknowledgedAgentsByPaneKey && typeof ui.acknowledgedAgentsByPaneKey === "object") {
      return {
        acknowledgedAgentsByPaneKey: ui.acknowledgedAgentsByPaneKey,
        manuallyUnreadTurnsByPaneKey: ui.manuallyUnreadTurnsByPaneKey && typeof ui.manuallyUnreadTurnsByPaneKey === "object" ? ui.manuallyUnreadTurnsByPaneKey : {}
      };
    }
    const marksResp = await call("agentActivity.marks", {}).catch(() => null);
    const marks = marksResp?.ok ? marksResp.result?.marks : null;
    if (marks && typeof marks === "object") {
      return {
        acknowledgedAgentsByPaneKey: marks.acknowledgedAgentsByPaneKey && typeof marks.acknowledgedAgentsByPaneKey === "object" ? marks.acknowledgedAgentsByPaneKey : {},
        manuallyUnreadTurnsByPaneKey: marks.manuallyUnreadTurnsByPaneKey && typeof marks.manuallyUnreadTurnsByPaneKey === "object" ? marks.manuallyUnreadTurnsByPaneKey : {}
      };
    }
    return { acknowledgedAgentsByPaneKey: {}, manuallyUnreadTurnsByPaneKey: {} };
  }
  async fetchBotChats(nowMs = Date.now()) {
    return this.withSession(async (call) => {
      const botsResp = await call("bots.list", {});
      if (!botsResp.ok) {
        throw new Error(botsResp.error?.message || "Could not load the bot list");
      }
      await this.enableSessionCaps(call);
      const bots = botsResp.result?.bots ?? [];
      const avatarPathsByBot = /* @__PURE__ */ new Map();
      const remoteAvatarBots = /* @__PURE__ */ new Map();
      const activityMarks = await this.readActivityMarks(call);
      const groups = await Promise.all(
        bots.map(async (bot) => {
          const profile = this.buildBotProfile(bot, avatarPathsByBot, remoteAvatarBots);
          const [treeResp, listResp] = await Promise.all([
            call("bots.chatTree", { botId: bot.id }).catch(() => null),
            call("bots.chats", { botId: bot.id }).catch(() => null)
          ]);
          const treeChats = Array.isArray(treeResp?.result?.chats) ? treeResp.result.chats : [];
          const listChats = Array.isArray(listResp?.result?.chats) ? listResp.result.chats : [];
          const treeById = new Map(treeChats.map((c) => [c.chatId, c]));
          const listById = new Map(listChats.map((c) => [c.id, c]));
          const allIds = Array.from(/* @__PURE__ */ new Set([...treeById.keys(), ...listById.keys()]));
          const recentSet = /* @__PURE__ */ new Set();
          for (const [sid, createdMs] of this.recentlyOpenedTabs.entries()) {
            if (nowMs - createdMs < 2 * 36e5) recentSet.add(sid);
            else this.recentlyOpenedTabs.delete(sid);
          }
          let homeChat = null;
          const subChats = [];
          for (const cid of allIds) {
            if (!cid) continue;
            const tc = treeById.get(cid);
            const lc = listById.get(cid);
            const isHome = Boolean(lc?.home || tc?.origin === "home" || lc?.title === "Home");
            const isClosed = Boolean(tc?.closed ?? lc?.closed);
            if (isClosed && !isHome) continue;
            if (!isHome && treeChats.length > 0 && !shouldIncludeSubChatInTree(tc, recentSet)) {
              continue;
            }
            const updatedAtMs = Number(tc?.lastActiveAt || lc?.lastActivityAt || 0);
            const age = formatRelativeAge(updatedAtMs || nowMs, nowMs);
            const rawPreview = tc?.preview || lc?.lastSaid || lc?.lastAsked || "";
            const preview = summarizeChatPreview(rawPreview);
            const liveRaw = String(tc?.live || "idle");
            const live = liveRaw === "replying" || liveRaw === "running" || liveRaw === "working" ? "replying" : "idle";
            const unread = shouldMarkChatUnread(tc, lc, live);
            const summary = {
              sessionId: cid,
              title: isHome ? "Home" : String(tc?.title || lc?.title || "Thread").trim() || "Thread",
              isHome,
              live,
              unread,
              preview,
              updatedAtMs,
              updatedLabel: updatedAtMs > 0 ? age.label : ""
            };
            if (isHome) {
              if (!homeChat || summary.updatedAtMs >= homeChat.updatedAtMs) {
                homeChat = summary;
              }
            } else {
              subChats.push(summary);
            }
          }
          const candidateUnreads = [
            ...homeChat?.unread ? [homeChat] : [],
            ...subChats.filter((c) => c.unread)
          ];
          if (candidateUnreads.length > 0) {
            await Promise.all(
              candidateUnreads.map(async (entry) => {
                const histResp = await call("agentSession.history", {
                  sessionId: entry.sessionId,
                  direction: "tail",
                  limit: 20
                }).catch(() => null);
                const tailItems = histResp?.result?.page?.items;
                if (histResp?.ok && Array.isArray(tailItems)) {
                  entry.unread = hasUnreadAssistantReplyInTail(tailItems);
                  if (entry.unread) {
                    const paneKey = paneKeyForSession(entry.sessionId);
                    const acknowledgedAt = Number(
                      activityMarks.acknowledgedAgentsByPaneKey[paneKey] ?? 0
                    );
                    const manuallyUnreadAt = Number(
                      activityMarks.manuallyUnreadTurnsByPaneKey[paneKey] ?? 0
                    );
                    const observedAt = latestEffectiveAssistantObservedAt(tailItems);
                    if (Number.isFinite(acknowledgedAt) && acknowledgedAt > 0 && observedAt !== null && acknowledgedAt >= observedAt && acknowledgedAt > manuallyUnreadAt) {
                      entry.unread = false;
                    }
                  }
                }
              })
            );
          }
          subChats.sort(
            (a, b) => Number(b.live !== "idle") - Number(a.live !== "idle") || Number(b.unread) - Number(a.unread) || b.updatedAtMs - a.updatedAtMs
          );
          const trimmedSubs = subChats.slice(0, 24);
          const unreadCount = (homeChat?.unread ? 1 : 0) + trimmedSubs.filter((c) => c.unread).length;
          const latestAtMs = Math.max(
            homeChat?.updatedAtMs ?? 0,
            trimmedSubs[0]?.updatedAtMs ?? 0
          );
          return {
            groupKey: `${this.hostId}::${bot.id}`,
            botId: bot.name,
            orcaBotId: bot.id,
            hostId: this.hostId,
            hostName: this.hostName,
            bot: profile,
            homeChat,
            subChats: trimmedSubs,
            unreadCount,
            latestAtMs
          };
        })
      );
      groups.sort(
        (a, b) => Number(b.unreadCount > 0) - Number(a.unreadCount > 0) || b.latestAtMs - a.latestAtMs
      );
      return {
        groups,
        avatarPathsByBot,
        remoteAvatarBots
      };
    });
  }
  async fetchChatThread({ sessionId, limit = 100 }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const safeLimit = Math.min(100, Math.max(20, Number(limit) || 100));
      const [resp, activityMarks, hostCapabilities] = await Promise.all([
        call("agentSession.history", {
          sessionId,
          direction: "tail",
          limit: safeLimit
        }),
        this.readActivityMarks(call),
        this.readHostCapabilities(call)
      ]);
      if (!resp?.ok || !resp.result?.page) {
        throw new Error(resp?.error?.message || "Could not load the chat history");
      }
      const headPage = resp.result.page;
      const pages = [Array.isArray(headPage.items) ? headPage.items : []];
      const pageFrames = [headPage];
      const countConversational = (arr) => arr.filter(
        (it) => it?.body?.kind === "message" && (it.body.role === "user" || it.body.role === "assistant")
      ).length;
      let totalMsgs = countConversational(pages[0]);
      let curPage = headPage;
      for (let step = 0; step < 4 && totalMsgs < 24; step += 1) {
        const nextCursor = curPage?.hasOlder ? curPage?.window?.nextCursor : null;
        if (!nextCursor) break;
        const olderResp = await call("agentSession.history", {
          sessionId,
          direction: "before",
          cursor: nextCursor,
          limit: 100
        }).catch(() => null);
        const olderPage = olderResp?.ok ? olderResp.result?.page : null;
        const olderItems = Array.isArray(olderPage?.items) ? olderPage.items : [];
        if (olderItems.length === 0) break;
        pages.unshift(olderItems);
        pageFrames.unshift(olderPage);
        totalMsgs += countConversational(olderItems);
        curPage = olderPage;
      }
      const seenIds = /* @__PURE__ */ new Set();
      const mergedItems = [];
      for (const list of pages) {
        for (const it of list) {
          const id = it?.itemId;
          if (id && seenIds.has(id)) continue;
          if (id) seenIds.add(id);
          mergedItems.push(it);
        }
      }
      const resolvedSessionId = headPage.sessionId || sessionId;
      const paneKey = paneKeyForSession(resolvedSessionId);
      const acknowledgedAt = Number(
        activityMarks.acknowledgedAgentsByPaneKey[paneKey] ?? 0
      );
      const submissions = [];
      const seenSubmissionIds = /* @__PURE__ */ new Set();
      for (const pageFrame of pageFrames) {
        for (const sub of Array.isArray(pageFrame?.submissions) ? pageFrame.submissions : []) {
          const clientMessageId = typeof sub?.clientMessageId === "string" ? sub.clientMessageId : "";
          if (!clientMessageId || seenSubmissionIds.has(clientMessageId)) continue;
          seenSubmissionIds.add(clientMessageId);
          submissions.push({
            clientMessageId,
            dispatchState: typeof sub?.dispatchState === "string" ? sub.dispatchState : "",
            providerItemId: typeof sub?.providerItemId === "string" && sub.providerItemId ? sub.providerItemId : null
          });
        }
      }
      return {
        sessionId: resolvedSessionId,
        fence: headPage.fence ?? null,
        working: Boolean(headPage.working),
        rawItems: mergedItems,
        submissions,
        queuedMessages: Array.isArray(headPage.queuedMessages) ? headPage.queuedMessages : [],
        queuedMessageSendSupported: hostCapabilities.includes(QUEUED_MESSAGES_RUNTIME_CAPABILITY),
        acknowledgedAt: Number.isFinite(acknowledgedAt) && acknowledgedAt > 0 ? acknowledgedAt : 0
      };
    });
  }
  async readVisualImageAsDataUrl(call, sessionId, src) {
    const maxBytes = 8 * 1024 * 1024;
    const chunks = [];
    let offset = 0;
    let mimeType = "image/png";
    let totalSize = null;
    for (let guard = 0; guard < 64; guard += 1) {
      const resp = await call("agentSession.readVisualImage", {
        sessionId,
        src,
        offset,
        maxBytes
      }).catch(() => null);
      if (!resp?.ok || !resp.result?.ok || typeof resp.result.base64 !== "string") {
        return null;
      }
      if (typeof resp.result.mimeType === "string" && resp.result.mimeType) {
        mimeType = resp.result.mimeType;
      }
      if (typeof resp.result.sizeBytes === "number") {
        totalSize = resp.result.sizeBytes;
      }
      const chunkBuf = Buffer.from(resp.result.base64, "base64");
      if (chunkBuf.byteLength === 0) break;
      chunks.push(chunkBuf);
      offset += chunkBuf.byteLength;
      if (totalSize === null || offset >= totalSize) break;
    }
    if (chunks.length === 0) return null;
    return `data:${mimeType};base64,${Buffer.concat(chunks).toString("base64")}`;
  }
  async readChatVisual({ sessionId, file }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const resp = await call("agentSession.readVisual", { sessionId, file });
      if (!resp?.ok || !resp.result?.ok) {
        throw new Error(resp?.result?.error || resp?.error?.message || "Could not load the visual");
      }
      let html = typeof resp.result.html === "string" ? resp.result.html : typeof resp.result.content === "string" ? resp.result.content : typeof resp.result.text === "string" ? resp.result.text : "";
      if (html) {
        const localSrcSet = /* @__PURE__ */ new Set();
        const isLocalVisualAsset = (val) => {
          const trimmed = String(val || "").trim();
          if (!trimmed) return false;
          return !/^(?:https?:|data:|blob:|mailto:|javascript:|\/\/|#)/i.test(trimmed);
        };
        for (const m of html.matchAll(/<img\b[^>]*?\bsrc=(["'])([^"']+)\1/gi)) {
          if (isLocalVisualAsset(m[2]) && localSrcSet.size < 16) localSrcSet.add(m[2]);
        }
        for (const m of html.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) {
          if (isLocalVisualAsset(m[2]) && localSrcSet.size < 16) localSrcSet.add(m[2]);
        }
        if (localSrcSet.size > 0) {
          const resolvedMap = /* @__PURE__ */ new Map();
          await Promise.all(
            Array.from(localSrcSet).map(async (src) => {
              const dataUrl = await this.readVisualImageAsDataUrl(call, sessionId, src);
              if (dataUrl) resolvedMap.set(src, dataUrl);
            })
          );
          if (resolvedMap.size > 0) {
            html = html.replace(
              /(<img\b[^>]*?\bsrc=(["']))([^"']+)(\2)/gi,
              (full, pre, _q, src, post) => resolvedMap.has(src) ? `${pre}${resolvedMap.get(src)}${post}` : full
            );
            html = html.replace(
              /(url\(\s*(['"]?))([^'")]+)(\2\s*\))/gi,
              (full, pre, _q, src, post) => resolvedMap.has(src) ? `${pre}${resolvedMap.get(src)}${post}` : full
            );
          }
        }
      }
      return { ok: true, html };
    });
  }
  async readChatAttachment({ path, orcaBotId }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const resp = await call("agentSessionAttachment.read", { path }).catch(() => null);
      if (resp?.ok && typeof resp.result?.content === "string") {
        return {
          data: Buffer.from(resp.result.content, "base64"),
          mimeType: typeof resp.result.mimeType === "string" && resp.result.mimeType ? resp.result.mimeType : "image/png"
        };
      }
      const botsResp = await call("bots.list", {}).catch(() => null);
      const bots = Array.isArray(botsResp?.result?.bots) ? botsResp.result.bots : [];
      const targetBot = (orcaBotId ? bots.find((b) => b.id === orcaBotId) : null) || bots.find((b) => typeof b?.folderWorkspaceId === "string" && b.folderWorkspaceId);
      if (targetBot?.folderWorkspaceId) {
        const imgResp = await call("files.readChatImage", {
          worktree: `folder:${targetBot.folderWorkspaceId}`,
          path
        }).catch(() => null);
        if (imgResp?.ok && typeof imgResp.result?.content === "string") {
          return {
            data: Buffer.from(imgResp.result.content, "base64"),
            mimeType: typeof imgResp.result.mimeType === "string" && imgResp.result.mimeType ? imgResp.result.mimeType : "image/png"
          };
        }
      }
      throw new Error(resp?.error?.message || "Could not load the attached image");
    });
  }
  async uploadSessionAttachment(call, sessionId, attachment) {
    return this.uploadAttachment(call, { sessionId }, attachment);
  }
  async uploadAttachment(call, target, attachment) {
    const safeName = normalizeUploadFileName(attachment?.name, attachment?.mimeType);
    const b64 = String(attachment?.contentBase64 || "").replace(/\s+/g, "");
    if (!b64) {
      throw new Error(`${safeName} is empty`);
    }
    const buf = Buffer.from(b64, "base64");
    if (buf.byteLength === 0) {
      throw new Error(`Could not read ${safeName}`);
    }
    if (buf.byteLength > MAX_SINGLE_ATTACHMENT_BYTES) {
      throw new Error(`${safeName} is larger than 20 MB and cannot be sent`);
    }
    const startResp = await call("agentSessionAttachment.uploadStart", {
      ...target,
      name: safeName,
      byteLength: buf.byteLength
    });
    const uploadId = startResp?.result?.uploadId;
    if (!startResp?.ok || typeof uploadId !== "string" || !uploadId) {
      throw new Error(startResp?.error?.message || `Could not start uploading ${safeName}`);
    }
    try {
      for (let offset = 0; offset < buf.byteLength; offset += ATTACHMENT_CHUNK_BYTES) {
        const chunk = buf.subarray(offset, Math.min(buf.byteLength, offset + ATTACHMENT_CHUNK_BYTES));
        const appResp = await call("agentSessionAttachment.uploadAppend", {
          uploadId,
          offset,
          contentBase64: chunk.toString("base64")
        });
        if (!appResp?.ok) {
          throw new Error(appResp?.error?.message || `Transferring ${safeName} failed`);
        }
      }
      const commitResp = await call("agentSessionAttachment.uploadCommit", { uploadId });
      const committedPath = commitResp?.result?.path;
      if (!commitResp?.ok || typeof committedPath !== "string" || !committedPath) {
        throw new Error(commitResp?.error?.message || `Saving ${safeName} failed`);
      }
      const finalName = typeof commitResp.result?.name === "string" && commitResp.result.name ? commitResp.result.name : safeName;
      const ext = extname(committedPath).toLowerCase();
      return {
        path: committedPath,
        name: finalName,
        isImage: IMAGE_ATTACHMENT_EXTS.has(ext)
      };
    } catch (err) {
      await call("agentSessionAttachment.uploadAbort", { uploadId }).catch(() => {
      });
      throw err;
    }
  }
  async openHomeChat({ orcaBotId }) {
    return this.withSession(async (call) => {
      const resp = await call("bots.chat.open", { botId: orcaBotId });
      if (!resp?.ok || !resp.result?.sessionId) {
        throw new Error(resp?.error?.message || "Could not open the Home chat");
      }
      return { sessionId: resp.result.sessionId };
    });
  }
  async startBotSubChat({ orcaBotId }) {
    return this.withSession(async (call) => {
      const newChatId = randomUUID();
      const resp = await call("bots.session.start", { botId: orcaBotId, newChatId });
      if (!resp?.ok || !resp.result?.sessionId) {
        throw new Error(resp?.error?.message || "Could not create a new thread");
      }
      this.recentlyOpenedTabs.set(resp.result.sessionId, Date.now());
      return { sessionId: resp.result.sessionId };
    });
  }
  async closeBotSubChat({ sessionId }) {
    return this.withSession(async (call) => {
      const resp = await call("agentSession.close", { sessionId });
      if (!resp?.ok) {
        throw new Error(resp?.error?.message || "Could not close the subchat");
      }
      this.recentlyOpenedTabs.delete(sessionId);
      return { ok: true };
    });
  }
  async markChatSeen({ sessionId }) {
    return this.withSession(async (call) => {
      const paneKey = paneKeyForSession(sessionId);
      const [resp] = await Promise.all([
        call("agentActivity.setRead", {
          paneKeys: [paneKey],
          read: true,
          upToTimestamp: Date.now()
        }),
        call("bots.chats.seen", { sessionIds: [sessionId] }).catch(() => null)
      ]);
      if (!resp?.ok) {
        throw new Error(resp?.error?.message || "Could not update the read state");
      }
      return { ok: true };
    });
  }
  async transcribeVoice({ pcm16Base64, sampleRate = 16e3 }) {
    const cleanB64 = String(pcm16Base64 || "").replace(/\s+/g, "");
    const buf = Buffer.from(cleanB64, "base64");
    if (buf.byteLength < 2 || buf.byteLength % 2 !== 0) {
      throw new Error("The audio data is empty or invalid");
    }
    const sr = Number(sampleRate);
    if (!Number.isFinite(sr) || sr < 8e3 || sr > 48e3) {
      throw new Error("Invalid audio sample rate");
    }
    const maxBytes = Math.floor(sr * 2 * 30);
    const trimmed = buf.byteLength > maxBytes ? buf.subarray(0, maxBytes - maxBytes % 2) : buf;
    return this.withSession(async (call) => {
      const dictationId = `voice-${randomUUID()}`;
      const startResp = await call("speech.dictation.start", { dictationId });
      if (!startResp?.ok) {
        throw new Error(startResp?.error?.message || "Could not start speech recognition");
      }
      try {
        const chunkBytes = 64e3;
        let seq = 0;
        for (let offset = 0; offset < trimmed.byteLength; offset += chunkBytes) {
          const slice = trimmed.subarray(
            offset,
            Math.min(trimmed.byteLength, offset + chunkBytes)
          );
          const chunkResp = await call("speech.dictation.chunk", {
            dictationId,
            audioBase64: slice.toString("base64"),
            sampleRate: sr,
            seq: seq++
          });
          if (!chunkResp?.ok) {
            throw new Error(chunkResp?.error?.message || "Could not send the audio data");
          }
        }
        const finishResp = await call("speech.dictation.finish", { dictationId });
        if (!finishResp?.ok) {
          throw new Error(finishResp?.error?.message || "Could not transcribe the audio");
        }
        return { text: String(finishResp.result?.text ?? "").trim() };
      } catch (err) {
        await call("speech.dictation.cancel", { dictationId }).catch(() => {
        });
        throw err;
      }
    });
  }
  async sendChatMessage({
    sessionId,
    text,
    attachments = [],
    clientOperationId,
    expectedRuntimeFence
  }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const cleanText = String(text || "").trimEnd();
      const uploaded = [];
      for (const att of Array.isArray(attachments) ? attachments : []) {
        uploaded.push(await this.uploadSessionAttachment(call, sessionId, att));
      }
      const imageUploads = uploaded.filter((u) => u.isImage);
      const fileUploads = uploaded.filter((u) => !u.isImage);
      const fileLines = fileUploads.map((f) => `[Attachment: ${f.name} (${f.path})]`);
      const combinedText = [cleanText, ...fileLines].filter((part) => part.trim().length > 0).join("\n");
      const blocks = [
        ...combinedText.trim().length > 0 ? [{ type: "text", text: combinedText }] : [],
        ...imageUploads.map((img) => ({ type: "image-ref", path: img.path }))
      ];
      if (blocks.length === 0) {
        throw new Error("The message is empty");
      }
      const opId = normalizeDurableOperationId(
        clientOperationId,
        sessionId,
        JSON.stringify(blocks)
      );
      const delivery = "queue-if-active";
      const messageBody = {
        kind: "message",
        role: "user",
        blocks
      };
      const payloadFingerprint = computeOrcaOperationFingerprint({
        method: "agentSession.send",
        sessionId,
        fields: {
          body: messageBody,
          delivery
        }
      });
      const resolveFence = async () => {
        const hist = await call("agentSession.history", {
          sessionId,
          direction: "tail",
          limit: 1
        });
        const rawFence = hist?.result?.page?.fence;
        return normalizeRuntimeFence(rawFence) ?? null;
      };
      const parsedFence = normalizeRuntimeFence(expectedRuntimeFence);
      let fence = parsedFence !== void 0 ? parsedFence : await resolveFence();
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const resp = await call("agentSession.send", {
          delivery,
          envelope: {
            sessionId,
            clientOperationId: opId,
            expectedRuntimeFence: fence,
            payloadFingerprint
          },
          body: messageBody
        });
        if (!resp?.ok) {
          throw new Error(resp?.error?.message || "Could not send the message");
        }
        if (resp.result?.ok !== false) {
          return { accepted: true, operationId: opId, payloadFingerprint };
        }
        const code = String(resp.result?.refusal?.code || "");
        if (attempt === 0 && (code.includes("fence") || code.includes("stale"))) {
          fence = await resolveFence();
          continue;
        }
        throw new Error(resp.result?.refusal?.message || code || "The reply was rejected");
      }
      return { accepted: true, operationId: opId, payloadFingerprint };
    });
  }
  async sendQueuedMessage({
    sessionId,
    messageId,
    clientOperationId,
    expectedRuntimeFence
  }) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const cleanMessageId = typeof messageId === "string" ? messageId.trim() : "";
      if (!cleanMessageId) {
        throw new Error("No queued message specified");
      }
      const opId = normalizeDurableOperationId(
        clientOperationId,
        sessionId,
        `queued:${cleanMessageId}`
      );
      const fields = { messageId: cleanMessageId };
      const payloadFingerprint = computeOrcaOperationFingerprint({
        method: "agentSession.queuedMessageSend",
        sessionId,
        fields
      });
      const resolveFence = async () => {
        const hist = await call("agentSession.history", {
          sessionId,
          direction: "tail",
          limit: 1
        });
        return normalizeRuntimeFence(hist?.result?.page?.fence) ?? null;
      };
      const parsedFence = normalizeRuntimeFence(expectedRuntimeFence);
      let fence = parsedFence !== void 0 ? parsedFence : await resolveFence();
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const resp = await call("agentSession.queuedMessageSend", {
          messageId: cleanMessageId,
          envelope: {
            sessionId,
            clientOperationId: opId,
            expectedRuntimeFence: fence,
            payloadFingerprint
          }
        });
        if (!resp?.ok) {
          throw new Error(resp?.error?.message || "Could not send the queued message");
        }
        if (resp.result?.ok !== false) {
          return { accepted: true, operationId: opId, payloadFingerprint };
        }
        const code = String(resp.result?.refusal?.code || "");
        if (attempt === 0 && (code.includes("fence") || code.includes("stale"))) {
          fence = await resolveFence();
          continue;
        }
        throw new Error(
          resp.result?.refusal?.message || code || "Could not send the queued message"
        );
      }
      return { accepted: true, operationId: opId, payloadFingerprint };
    });
  }
  async fetchOrcaUsage(nowMs = Date.now()) {
    return this.withSession(async (call) => {
      await this.enableSessionCaps(call);
      const hostDisplay = this.isLocal && this.hostName === "local" ? "Local" : this.hostName;
      const results = [];
      const accResp = await call("accounts.list", {}).catch(() => null);
      const accResult = accResp?.ok ? accResp.result : null;
      const rateLimits = accResult?.rateLimits ?? null;
      const formatRateLimitRecord = (fallbackKey, rl) => {
        if (!rl || typeof rl !== "object" || rl.status !== "ok") return null;
        const provId = String(rl.provider || fallbackKey).toLowerCase();
        const windows = [];
        const windowMinutesOf = (w) => typeof w?.windowMinutes === "number" && Number.isFinite(w.windowMinutes) && w.windowMinutes > 0 ? w.windowMinutes : null;
        if (Array.isArray(rl.buckets) && rl.buckets.length > 0 && provId === "antigravity") {
          for (const b of rl.buckets) {
            if (!b || typeof b.usedPercent !== "number") continue;
            const shortLabel = b.id === "gemini-5h" ? "Gemini \xB7 5h window" : b.id === "gemini-weekly" ? "Gemini \xB7 Weekly" : b.id === "3p-5h" ? "Claude/GPT \xB7 5h window" : b.id === "3p-weekly" ? "Claude/GPT \xB7 Weekly" : String(b.name || b.id);
            windows.push({
              id: String(b.id || shortLabel),
              label: shortLabel,
              usedPercent: Math.round(b.usedPercent * 10) / 10,
              resetsAt: typeof b.resetsAt === "number" ? b.resetsAt : null,
              windowMinutes: windowMinutesOf(b)
            });
          }
        } else {
          if (rl.session && typeof rl.session.usedPercent === "number") {
            windows.push({
              id: "5h",
              label: "5h window",
              usedPercent: Math.round(rl.session.usedPercent * 10) / 10,
              resetsAt: typeof rl.session.resetsAt === "number" ? rl.session.resetsAt : null,
              windowMinutes: windowMinutesOf(rl.session)
            });
          }
          if (rl.weekly && typeof rl.weekly.usedPercent === "number") {
            windows.push({
              id: "weekly",
              label: "Weekly",
              usedPercent: Math.round(rl.weekly.usedPercent * 10) / 10,
              resetsAt: typeof rl.weekly.resetsAt === "number" ? rl.weekly.resetsAt : null,
              windowMinutes: windowMinutesOf(rl.weekly)
            });
          }
          if (rl.monthly && typeof rl.monthly.usedPercent === "number") {
            windows.push({
              id: "monthly",
              label: "Monthly",
              usedPercent: Math.round(rl.monthly.usedPercent * 10) / 10,
              resetsAt: typeof rl.monthly.resetsAt === "number" ? rl.monthly.resetsAt : null,
              windowMinutes: windowMinutesOf(rl.monthly)
            });
          }
        }
        if (windows.length === 0) return null;
        const rawPlan = typeof rl.planType === "string" && rl.planType !== "free" ? rl.planType.replace(/_/g, " ").toUpperCase() : null;
        const matchedEmail = rl.usageMetadata?.readingAccount?.email || provId === "claude" && accResult?.claude?.email || provId === "codex" && accResult?.codex?.email || provId === "antigravity" && Array.isArray(rateLimits?.antigravityAccounts) && rateLimits.antigravityAccounts.find(
          (a) => a?.id && a.id === rl.usageMetadata?.readingAccount?.accountId
        )?.email || null;
        const windowSig = windows.map((w) => `${w.id}:${w.usedPercent}:${Math.round((w.resetsAt ?? 0) / 1e4)}`).join("|");
        const accIdentity = matchedEmail ? `email:${String(matchedEmail).trim().toLowerCase()}` : `win:${rawPlan || ""}:${windowSig}`;
        const fingerprint = createHash3("sha256").update(`${provId}::${accIdentity}`).digest("hex").slice(0, 16);
        return {
          id: `orca-${provId}-${this.hostId}`,
          name: PROVIDER_DISPLAY_NAMES[provId] || provId,
          source: "orca",
          hostName: hostDisplay,
          ...this.isLocal ? {} : { memoryOnly: true },
          accountFingerprint: fingerprint,
          configured: true,
          error: typeof rl.error === "string" && rl.error ? rl.error : null,
          plan: rawPlan,
          windows,
          creditsRemainingUsd: null,
          creditsLimitUsd: null,
          updatedAt: typeof rl.updatedAt === "number" ? rl.updatedAt : nowMs
        };
      };
      if (rateLimits && typeof rateLimits === "object") {
        const order = [
          "claude",
          "codex",
          "antigravity",
          "opencodeGo",
          "grok",
          "cursor",
          "copilot",
          "deepseek",
          "kimi",
          "minimax"
        ];
        for (const key of order) {
          const formatted = formatRateLimitRecord(key, rateLimits[key]);
          if (formatted) results.push(formatted);
        }
        if (results.length > 0) return results;
      }
      const botsResp = await call("bots.list", {});
      if (!botsResp?.ok) return [];
      const bots = botsResp.result?.bots ?? [];
      const byAgent = /* @__PURE__ */ new Map();
      for (const bot of bots) {
        const agent = String(bot.agent || "claude");
        if (!byAgent.has(agent)) byAgent.set(agent, bot);
      }
      for (const [agent, bot] of byAgent.entries()) {
        try {
          const opened = await call("bots.chat.open", { botId: bot.id });
          const sid = opened?.result?.sessionId;
          if (!sid) continue;
          const usageResp = await call("agentSession.accountUsage", { sessionId: sid });
          const formatted = formatRateLimitRecord(agent, usageResp?.result?.rateLimits);
          if (formatted) results.push(formatted);
        } catch {
        }
      }
      return results;
    });
  }
};
function discoverPairedHosts({ pairingFilePath, environmentsFilePath }) {
  const hosts = [];
  if (pairingFilePath && existsSync(pairingFilePath)) {
    hosts.push({
      hostId: "local",
      hostName: "local",
      isLocal: true,
      pairingFilePath
    });
  }
  if (environmentsFilePath && existsSync(environmentsFilePath)) {
    try {
      const raw = JSON.parse(readFileSync2(environmentsFilePath, "utf8"));
      for (const env of raw?.environments ?? []) {
        const endpoints = Array.isArray(env?.endpoints) ? env.endpoints : [];
        const preferred = endpoints.find((ep) => ep.id && ep.id === env.preferredEndpointId && ep.kind === "websocket") || endpoints.find((ep) => ep.kind === "websocket") || endpoints[0];
        if (!preferred?.endpoint || !preferred?.publicKeyB64 || !preferred?.deviceToken) continue;
        const name = String(env.name || env.id || "").trim();
        if (!name || name === "local") continue;
        hosts.push({
          hostId: name,
          hostName: name,
          isLocal: false,
          offer: {
            endpoint: preferred.endpoint,
            publicKeyB64: preferred.publicKeyB64,
            deviceToken: preferred.deviceToken
          }
        });
      }
    } catch {
    }
  }
  return hosts;
}
function canonicalOrcaJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value ?? null);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalOrcaJson).join(",")}]`;
  }
  const entries = Object.entries(value).filter(([, v]) => v !== void 0).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => `${JSON.stringify(k)}:${canonicalOrcaJson(v)}`);
  return `{${entries.join(",")}}`;
}
function computeOrcaOperationFingerprint(spec) {
  return createHash3("sha256").update(canonicalOrcaJson(spec), "utf8").digest("hex");
}
function normalizeDurableOperationId(rawId, sessionId, text) {
  if (typeof rawId === "string" && /^\d{13}-[0-9a-f]{32}$/.test(rawId)) {
    return rawId;
  }
  const ts = String(Date.now()).padStart(13, "0").slice(0, 13);
  if (typeof rawId === "string" && rawId.trim()) {
    const hex = createHash3("sha256").update(`${sessionId}\0${rawId}\0${text}`, "utf8").digest("hex").slice(0, 32);
    return `${ts}-${hex}`;
  }
  return `${ts}-${randomUUID().replace(/-/g, "").toLowerCase()}`;
}
function normalizeRuntimeFence(value) {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  }
  return void 0;
}
var REMOTE_KNOWN_MS = 3e4;
var OrcaMultiHostClient = class {
  constructor({
    pairingFilePath,
    environmentsFilePath = join2(homedir2(), ".config", "orca", "orca-environments.json"),
    botsRootDir,
    createHostClient
  } = {}) {
    this.pairingFilePath = pairingFilePath;
    this.environmentsFilePath = environmentsFilePath;
    this.botsRootDir = botsRootDir;
    this.createHostClient = createHostClient;
    this.clientsByHost = /* @__PURE__ */ new Map();
    this.botHostMap = /* @__PURE__ */ new Map();
    this.remoteKnown = /* @__PURE__ */ new Map();
    this.remoteChatsKnown = /* @__PURE__ */ new Map();
    this.remoteWrites = /* @__PURE__ */ new Map();
  }
  refreshClients() {
    const hostConfigs = discoverPairedHosts({
      pairingFilePath: this.pairingFilePath,
      environmentsFilePath: this.environmentsFilePath
    });
    const nextMap = /* @__PURE__ */ new Map();
    for (const cfg of hostConfigs) {
      const client = typeof this.createHostClient === "function" ? this.createHostClient(cfg) : new OrcaPairedRpcClient(cfg.pairingFilePath || "/unused", {
        offer: cfg.offer,
        hostId: cfg.hostId,
        hostName: cfg.hostName,
        isLocal: cfg.isLocal,
        botsRootDir: this.botsRootDir
      });
      nextMap.set(cfg.hostId, { cfg, client });
    }
    this.clientsByHost = nextMap;
    return Array.from(nextMap.values());
  }
  needsPairing() {
    return this.refreshClients().length === 0;
  }
  resolveHost(hostId, orcaBotId) {
    if (this.clientsByHost.size === 0) {
      this.refreshClients();
    }
    const targetId = hostId || this.botHostMap.get(orcaBotId);
    const found = this.clientsByHost.get(targetId);
    if (!found) {
      throw new Error(`Target host not found (${targetId ?? "unknown"})`);
    }
    return found;
  }
  hostKind(hostId, orcaBotId) {
    try {
      const { cfg } = this.resolveHost(hostId, orcaBotId);
      return cfg.isLocal ? "local" : "remote";
    } catch {
      const targetId = hostId || this.botHostMap.get(orcaBotId);
      return targetId && targetId !== "local" ? "remote" : "local";
    }
  }
  // Remote hosts can be slow. Unless fresh is requested, return the last scan result so the list does not wait on it.
  async readHost({ cfg, client }, nowMs, fresh) {
    if (cfg.isLocal) return client.fetchAllInbox(nowMs);
    let outcome = this.remoteKnown.get(cfg.hostId);
    if (fresh || !outcome || Date.now() - outcome.at >= REMOTE_KNOWN_MS) {
      const writes = this.remoteWrites.get(cfg.hostId);
      outcome = await client.fetchAllInbox(nowMs).then(
        (result2) => ({ result: result2 }),
        (error) => ({ error })
      );
      if (this.remoteWrites.get(cfg.hostId) === writes) {
        this.remoteKnown.set(cfg.hostId, { ...outcome, at: Date.now() });
      }
    }
    if (outcome.error) throw outcome.error;
    return outcome.result;
  }
  async writeToHost(hostId, orcaBotId, write) {
    const { cfg, client } = this.resolveHost(hostId, orcaBotId);
    try {
      return await write(client);
    } finally {
      this.remoteKnown.delete(cfg.hostId);
      this.remoteChatsKnown.delete(cfg.hostId);
      this.remoteWrites.set(cfg.hostId, (this.remoteWrites.get(cfg.hostId) ?? 0) + 1);
    }
  }
  async fetchAllInbox(nowMs = Date.now(), { fresh = false } = {}) {
    const entries = this.refreshClients();
    if (entries.length === 0) throw new PairingRequiredError();
    const bots = {};
    const items = [];
    const failedBots = [];
    const offlineHosts = [];
    const imagePathsByUid = /* @__PURE__ */ new Map();
    const avatarPathsByBot = /* @__PURE__ */ new Map();
    const remoteAvatarBots = /* @__PURE__ */ new Map();
    let succeededHosts = 0;
    let firstError = null;
    await Promise.all(
      entries.map(async (entry) => {
        const { cfg } = entry;
        try {
          const res = await this.readHost(entry, nowMs, fresh);
          succeededHosts += 1;
          for (const [botName, profile] of Object.entries(res.bots || {})) {
            bots[botName] = {
              ...profile,
              hostId: cfg.hostId,
              hostName: cfg.hostName
            };
            if (profile.orcaBotId) {
              this.botHostMap.set(profile.orcaBotId, cfg.hostId);
            }
          }
          for (const item of res.items || []) {
            items.push({
              ...item,
              hostId: cfg.hostId,
              hostName: cfg.hostName
            });
            if (item.orcaBotId) {
              this.botHostMap.set(item.orcaBotId, cfg.hostId);
            }
          }
          for (const fb of res.failedBots || []) {
            failedBots.push(cfg.isLocal ? fb : `${fb} (${cfg.hostName})`);
          }
          for (const [k, v] of res.imagePathsByUid || []) {
            imagePathsByUid.set(k, v);
          }
          for (const [k, v] of res.avatarPathsByBot || []) {
            avatarPathsByBot.set(k, v);
          }
          for (const [k, v] of res.remoteAvatarBots || []) {
            remoteAvatarBots.set(k, { ...v, hostId: cfg.hostId });
          }
        } catch (err) {
          if (!firstError) firstError = err;
          offlineHosts.push(cfg.isLocal ? hostname() : cfg.hostName);
        }
      })
    );
    if (succeededHosts === 0) {
      throw firstError || new Error("Could not load items from Orca");
    }
    items.sort(
      (a, b) => Number(b.unread) - Number(a.unread) || a.updatedAtMinutesAgo - b.updatedAtMinutesAgo
    );
    return {
      bots,
      items,
      failedBots,
      offlineHosts,
      imagePathsByUid,
      avatarPathsByBot,
      remoteAvatarBots
    };
  }
  async readRemoteBotAvatar({ hostId, orcaBotId }) {
    const { client } = this.resolveHost(hostId, orcaBotId);
    if (typeof client.readBotAvatar !== "function") return null;
    return client.readBotAvatar(orcaBotId);
  }
  async readRemoteImage({ hostId, worktree, path }) {
    return this.resolveHost(hostId).client.readImage({ worktree, path });
  }
  async markItem({ hostId, orcaBotId, uid, seen, unread }) {
    return this.writeToHost(
      hostId,
      orcaBotId,
      (client) => client.markItem({ orcaBotId, uid, seen, unread })
    );
  }
  async submitAnswer({
    hostId,
    orcaBotId,
    itemNumber,
    text,
    questionId,
    requestId,
    attachments
  }) {
    return this.writeToHost(
      hostId,
      orcaBotId,
      (client) => client.submitAnswer({ orcaBotId, itemNumber, text, questionId, requestId, attachments })
    );
  }
  async fetchAllChats(nowMs = Date.now(), { fresh = false } = {}) {
    const entries = this.refreshClients();
    if (entries.length === 0) throw new PairingRequiredError();
    const groups = [];
    const offlineHosts = [];
    const avatarPathsByBot = /* @__PURE__ */ new Map();
    const remoteAvatarBots = /* @__PURE__ */ new Map();
    let succeeded = 0;
    let firstError = null;
    await Promise.all(
      entries.map(async ({ cfg, client }) => {
        if (typeof client.fetchBotChats !== "function") return;
        try {
          let res;
          if (cfg.isLocal) {
            res = await client.fetchBotChats(nowMs);
          } else {
            const cached = this.remoteChatsKnown.get(cfg.hostId);
            if (!fresh && cached && Date.now() - cached.at < REMOTE_KNOWN_MS) {
              if (cached.error) throw cached.error;
              res = cached.result;
            } else {
              res = await client.fetchBotChats(nowMs);
              this.remoteChatsKnown.set(cfg.hostId, { result: res, at: Date.now() });
            }
          }
          succeeded += 1;
          for (const g of res.groups || []) {
            groups.push({ ...g, hostId: cfg.hostId, hostName: cfg.hostName });
            if (g.orcaBotId) this.botHostMap.set(g.orcaBotId, cfg.hostId);
          }
          for (const [k, v] of res.avatarPathsByBot || []) avatarPathsByBot.set(k, v);
          for (const [k, v] of res.remoteAvatarBots || []) {
            remoteAvatarBots.set(k, { ...v, hostId: cfg.hostId });
          }
        } catch (err) {
          if (!firstError) firstError = err;
          if (!cfg.isLocal) {
            this.remoteChatsKnown.set(cfg.hostId, { error: err, at: Date.now() });
          }
          offlineHosts.push(cfg.isLocal ? hostname() : cfg.hostName);
        }
      })
    );
    if (succeeded === 0 && firstError) {
      throw firstError;
    }
    groups.sort(
      (a, b) => Number(b.unreadCount > 0) - Number(a.unreadCount > 0) || b.latestAtMs - a.latestAtMs
    );
    return { groups, offlineHosts, avatarPathsByBot, remoteAvatarBots };
  }
  async fetchChatThread({ hostId, sessionId, limit }) {
    const { client } = this.resolveHost(hostId || "local");
    return client.fetchChatThread({ sessionId, limit });
  }
  async readChatVisual({ hostId, sessionId, file }) {
    const { client } = this.resolveHost(hostId || "local");
    return client.readChatVisual({ sessionId, file });
  }
  async readChatAttachment({ hostId, path, orcaBotId }) {
    const { client } = this.resolveHost(hostId || "local", orcaBotId);
    return client.readChatAttachment({ path, orcaBotId });
  }
  async openHomeChat({ hostId, orcaBotId }) {
    return this.writeToHost(hostId, orcaBotId, (client) => client.openHomeChat({ orcaBotId }));
  }
  async startBotSubChat({ hostId, orcaBotId }) {
    return this.writeToHost(hostId, orcaBotId, (client) => client.startBotSubChat({ orcaBotId }));
  }
  async closeBotSubChat({ hostId, orcaBotId, sessionId }) {
    return this.writeToHost(
      hostId || "local",
      orcaBotId,
      (client) => client.closeBotSubChat({ sessionId })
    );
  }
  async markChatSeen({ hostId, orcaBotId, sessionId }) {
    return this.writeToHost(
      hostId || "local",
      orcaBotId,
      (client) => client.markChatSeen({ sessionId })
    );
  }
  async transcribeVoice({ pcm16Base64, sampleRate = 16e3 }) {
    const entries = this.refreshClients();
    const localEntry = entries.find((e) => e.cfg.isLocal) ?? entries[0];
    if (!localEntry) {
      throw new Error("No local Orca connection for speech recognition was found");
    }
    return localEntry.client.transcribeVoice({ pcm16Base64, sampleRate });
  }
  async sendChatMessage({
    hostId,
    orcaBotId,
    sessionId,
    text,
    attachments,
    clientOperationId,
    expectedRuntimeFence
  }) {
    return this.writeToHost(
      hostId || "local",
      orcaBotId,
      (client) => client.sendChatMessage({
        sessionId,
        text,
        attachments,
        clientOperationId,
        expectedRuntimeFence
      })
    );
  }
  async sendQueuedMessage({
    hostId,
    orcaBotId,
    sessionId,
    messageId,
    clientOperationId,
    expectedRuntimeFence
  }) {
    return this.writeToHost(
      hostId || "local",
      orcaBotId,
      (client) => client.sendQueuedMessage({
        sessionId,
        messageId,
        clientOperationId,
        expectedRuntimeFence
      })
    );
  }
  async fetchOrcaUsage(nowMs = Date.now()) {
    const entries = [...this.refreshClients()].sort(
      (a, b) => Number(Boolean(b.client?.isLocal)) - Number(Boolean(a.client?.isLocal))
    );
    if (entries.length === 0) throw new PairingRequiredError();
    const byFp = /* @__PURE__ */ new Map();
    const out = [];
    const resultsPerHost = await Promise.all(
      entries.map(async ({ client }) => {
        if (typeof client.fetchOrcaUsage !== "function") return { ok: true, list: [] };
        try {
          return { ok: true, list: await client.fetchOrcaUsage(nowMs) || [] };
        } catch (err) {
          return { ok: false, list: [], error: err };
        }
      })
    );
    if (entries.length > 0 && resultsPerHost.every((result2) => !result2.ok)) {
      throw resultsPerHost[0]?.error || new Error("Could not load Orca usage");
    }
    for (const result2 of resultsPerHost) {
      for (const item of result2.list) {
        const key = item.accountFingerprint || item.id;
        const existing = byFp.get(key);
        if (existing) {
          if (item.memoryOnly === true) existing.memoryOnly = true;
          if (item.hostName && existing.hostName && !existing.hostName.includes(item.hostName)) {
            existing.hostName = `${existing.hostName} \xB7 ${item.hostName}`;
          }
        } else {
          const clone = { ...item };
          byFp.set(key, clone);
          out.push(clone);
        }
      }
    }
    return out;
  }
};

// server/providerUsage.mjs
import { existsSync as existsSync3 } from "node:fs";
import { readFile as readFile3 } from "node:fs/promises";
import { homedir as homedir6, hostname as hostname2 } from "node:os";
import { join as join6 } from "node:path";

// server/ompCli.mjs
import { execFile as execFile2 } from "node:child_process";
import { homedir as homedir3 } from "node:os";
import { join as join3 } from "node:path";
var OMP_PROVIDER_NAMES = /* @__PURE__ */ new Map([
  ["stencil", "Oh My Pi Pass"],
  ["anthropic", "Claude"],
  ["openai-codex", "Codex"],
  ["opencode-go", "OpenCode Go"],
  ["commandcode", "Command Code"],
  ["cursor", "Cursor"],
  ["github-copilot", "GitHub Copilot"],
  ["xai-oauth", "Grok"],
  ["xai", "Grok"],
  ["ollama-cloud", "Ollama Cloud"]
]);
function ompProviderName(providerId) {
  if (typeof providerId !== "string" || !providerId.trim()) return null;
  return OMP_PROVIDER_NAMES.get(providerId) || providerId;
}
function runOmpCommand(args, { homeDir = homedir3(), signal } = {}) {
  const env = { ...process.env, HOME: homeDir };
  if (homeDir !== homedir3()) env.PI_CODING_AGENT_DIR = join3(homeDir, ".omp", "agent");
  const { promise, resolve: resolve2, reject } = Promise.withResolvers();
  execFile2(
    "omp",
    args,
    { env, signal, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
    (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }
      resolve2(stdout);
    }
  );
  return promise;
}

// server/usageLedger.mjs
import { createReadStream, existsSync as existsSync2 } from "node:fs";
import { mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { homedir as homedir4 } from "node:os";
import { dirname, join as join4, relative, sep as sep2 } from "node:path";
var LOOKBACK_DAYS = 28;
var LEDGER_CACHE_VERSION = 2;
var WINDOW_BUCKET_MS = 1e4;
var WINDOW_LOOKBACK_MS = 8 * 864e5;
var UNCLASSIFIED_PROVIDER = "Unclassified";
var OTHER_MODELS_PROVIDER = "Other models";
var CLAUDE_MODEL_PATTERN = /^claude-(?:\d|[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*-\d)/;
var CLASSIFIER_TAG = "pricing-v4";
var RE_MSG_ID = /"id"\s*:\s*"(msg_[a-zA-Z0-9_-]+)"/;
var RE_TIMESTAMP = /"timestamp"\s*:\s*"([^"]+)"/;
var RE_MODEL = /"model"\s*:\s*"([^"]+)"/;
var RE_INPUT = /"input_tokens"\s*:\s*(\d+)/;
var RE_CACHE_READ = /"cache_read_input_tokens"\s*:\s*(\d+)/;
var RE_CACHE_WRITE = /"cache_creation_input_tokens"\s*:\s*(\d+)/;
var RE_OUTPUT = /"output_tokens"\s*:\s*(\d+)/;
var dateFormatters = /* @__PURE__ */ new Map();
function detachString(value) {
  return Buffer.from(value, "utf8").toString("utf8");
}
function forEachLineBuffer(filePath, startOffset, onLine, { skipPartialFirst = false, stopOffset = null } = {}) {
  return new Promise((resolve2) => {
    if (stopOffset !== null && stopOffset <= startOffset) {
      resolve2(startOffset);
      return;
    }
    const stream = createReadStream(filePath, {
      start: startOffset,
      ...stopOffset !== null ? { end: stopOffset - 1 } : {},
      highWaterMark: 256 * 1024
    });
    let leftover = null;
    let leftoverStart = startOffset;
    let nextChunkStart = startOffset;
    let skipPartial = skipPartialFirst && startOffset > 0;
    let consumedOffset = startOffset;
    stream.on("data", (chunk) => {
      const chunkStart = nextChunkStart;
      nextChunkStart += chunk.length;
      let buf;
      let base;
      if (leftover) {
        buf = Buffer.concat([leftover, chunk]);
        base = leftoverStart;
        leftover = null;
      } else {
        buf = chunk;
        base = chunkStart;
      }
      let start = 0;
      let nl = buf.indexOf(10, start);
      if (skipPartial) {
        if (nl === -1) return;
        start = nl + 1;
        skipPartial = false;
        nl = buf.indexOf(10, start);
      }
      while (nl !== -1) {
        onLine(buf.subarray(start, nl));
        consumedOffset = base + nl + 1;
        start = nl + 1;
        nl = buf.indexOf(10, start);
      }
      if (start < buf.length) {
        leftover = Buffer.from(buf.subarray(start));
        leftoverStart = base + start;
      }
    });
    stream.on("end", () => resolve2(consumedOffset));
    stream.on("error", () => resolve2(consumedOffset));
  });
}
var CLAUDE_OUTPUT_MARKER = Buffer.from('"output_tokens":');
var OMP_USAGE_MARKER_BUFFER = Buffer.from('"usage":{');
function pad2(n) {
  return String(n).padStart(2, "0");
}
function resolveLocalTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}
function formatterFor(timeZone) {
  let formatter = dateFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    });
    dateFormatters.set(timeZone, formatter);
  }
  return formatter;
}
function dateKeyAt(epochMs, timeZone = null) {
  if (!timeZone) {
    const local = new Date(epochMs);
    return `${local.getFullYear()}-${pad2(local.getMonth() + 1)}-${pad2(local.getDate())}`;
  }
  const parts = formatterFor(timeZone).formatToParts(new Date(epochMs));
  let year = "";
  let month = "";
  let day = "";
  for (const part of parts) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
  }
  return `${year}-${month}-${day}`;
}
function localDateKeys(nowMs = Date.now(), count = LOOKBACK_DAYS, timeZone = null) {
  const [year, month, day] = dateKeyAt(nowMs, timeZone).split("-").map(Number);
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(year, month - 1, day - i));
    keys.push(`${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`);
  }
  return keys;
}
var CLAUDE_RATES = {
  fable52: { input: 8, cacheRead: 0.2, cacheWrite: 10, output: 40 },
  fable51: { input: 10, cacheRead: 0.25, cacheWrite: 12.5, output: 50 },
  fable5: { input: 10, cacheRead: 1, cacheWrite: 12.5, output: 50 },
  opus56: { input: 4, cacheRead: 0.2, cacheWrite: 5, output: 20 },
  opus5: { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
  opus41: { input: 15, cacheRead: 1.5, cacheWrite: 18.75, output: 75 },
  sonnet56: { input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10 },
  sonnet5: { input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10 },
  sonnet46: { input: 3, cacheRead: 0.3, cacheWrite: 3.75, output: 15 },
  haiku55: { input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5 },
  haiku55Long: { input: 0.5, cacheRead: 0.05, cacheWrite: 0.625, output: 2.5 },
  haiku45: { input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 5 },
  // Unknown claude-* names use the current Sonnet 5.6 list price until their own rate is known.
  unknown: { input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10 }
};
function claudeRateFor(model, promptTokens) {
  const name = model.slice("claude-".length);
  if (name.startsWith("fable-") || name.startsWith("mythos-")) {
    const version = name.slice(name.indexOf("-") + 1);
    if (version.startsWith("5-2")) return CLAUDE_RATES.fable52;
    if (version.startsWith("5-1")) return CLAUDE_RATES.fable51;
    if (version === "5" || version.startsWith("5-")) return CLAUDE_RATES.fable5;
    return CLAUDE_RATES.fable52;
  }
  if (name.startsWith("opus-")) {
    const version = name.slice("opus-".length);
    if (version.startsWith("5-6") || version.startsWith("5-5")) return CLAUDE_RATES.opus56;
    if (version === "4" || version.startsWith("4-0") || version.startsWith("4-1")) {
      return CLAUDE_RATES.opus41;
    }
    if (version === "5" || version.startsWith("5-") || version.startsWith("4-")) {
      return CLAUDE_RATES.opus5;
    }
    return CLAUDE_RATES.opus56;
  }
  if (name.startsWith("sonnet-")) {
    const version = name.slice("sonnet-".length);
    if (version.startsWith("5-6") || version.startsWith("5-5")) return CLAUDE_RATES.sonnet56;
    if (version === "5") return CLAUDE_RATES.sonnet5;
    if (version.startsWith("4")) return CLAUDE_RATES.sonnet46;
    if (version.startsWith("5")) return CLAUDE_RATES.sonnet56;
    return CLAUDE_RATES.sonnet56;
  }
  if (name.startsWith("haiku-")) {
    const version = name.slice("haiku-".length);
    if (version.startsWith("4")) return CLAUDE_RATES.haiku45;
    return promptTokens > 1e5 ? CLAUDE_RATES.haiku55Long : CLAUDE_RATES.haiku55;
  }
  return CLAUDE_RATES.unknown;
}
function standardDeepSeekCost({ inp, cr, cw, out }) {
  const uncached = inp >= cr + cw && cr > 0 ? Math.max(0, inp - cr - cw) : inp;
  return (uncached * 0.3 + cr * 6e-3 + cw * 0.3 + out * 1.2) / 1e6;
}
function stripModelPrefix(model) {
  let name = String(model || "");
  const slash = name.lastIndexOf("/");
  if (slash >= 0) name = name.slice(slash + 1);
  const marker = "anthropic.";
  const at = name.toLowerCase().indexOf(marker);
  if (at >= 0) name = name.slice(at + marker.length);
  return name;
}
function classifyAndPriceTurn({ model, epochMs, inp, cr, cw, out }, timeZone = null) {
  const dateKey2 = dateKeyAt(epochMs, timeZone);
  const turn = { inp, cr, cw, out };
  if (model.startsWith("opendesign")) {
    const cost = (inp * 0.15 + cr * 3e-3 + cw * 0.15 + out * 0.6) / 1e6;
    return { provider: "OpenDesign", costUsd: cost, dateKey: dateKey2 };
  }
  if (model === "deepseek-v4.1-flash-1214") {
    return { provider: UNCLASSIFIED_PROVIDER, costUsd: standardDeepSeekCost(turn), dateKey: dateKey2 };
  }
  if (model === "deepseek-v4.1-flash:1214") {
    const utc = new Date(epochMs);
    const utcWeekday = utc.getUTCDay() >= 1 && utc.getUTCDay() <= 5;
    const isPeak = utcWeekday && utc.getUTCHours() >= 12 && utc.getUTCHours() < 18;
    const mult = isPeak ? 1 : 0.5;
    const cost = mult * ((inp * 0.3 + cr * 6e-3 + cw * 0.3 + out * 1.2) / 1e6);
    return { provider: "Ollama Cloud", costUsd: cost, dateKey: dateKey2 };
  }
  if (model === "deepseek-v4.1-flash") {
    const cost = 0.5 * ((inp * 0.3 + cr * 6e-3 + cw * 0.3 + out * 1.2) / 1e6);
    return { provider: "OpenCode Go", costUsd: cost, dateKey: dateKey2 };
  }
  if (model === "deepseek/deepseek-v4.1-flash") {
    const cost = 0.5 * ((inp * 0.3 + cr * 6e-3 + cw * 0.3 + out * 1.2) / 1e6);
    return { provider: "Command Code", costUsd: cost, dateKey: dateKey2 };
  }
  const head = stripModelPrefix(model);
  const claudeHead = head.replace(/\./g, "-");
  if (CLAUDE_MODEL_PATTERN.test(claudeHead)) {
    const rate = claudeRateFor(claudeHead, inp + cr + cw);
    const cost = (inp * rate.input + cr * rate.cacheRead + cw * rate.cacheWrite + out * rate.output) / 1e6;
    return { provider: "Claude", costUsd: cost, dateKey: dateKey2 };
  }
  if (head.startsWith("gpt-") || head === "codex" || head.startsWith("codex-")) {
    const cost = (inp * 2.5 + cr * 0.25 + out * 10) / 1e6;
    return { provider: "Codex", costUsd: cost, dateKey: dateKey2 };
  }
  if (head.startsWith("gemini")) {
    const cost = (inp * 1.25 + cr * 0.125 + out * 10) / 1e6;
    return { provider: "Antigravity", costUsd: cost, dateKey: dateKey2 };
  }
  return { provider: OTHER_MODELS_PROVIDER, costUsd: standardDeepSeekCost(turn), dateKey: dateKey2 };
}
function addTurnCost(days, turn, timeZone, sign) {
  const priced = classifyAndPriceTurn(turn, timeZone);
  if (!priced || priced.costUsd <= 0) return;
  const bucket = days[priced.dateKey] || (days[priced.dateKey] = {});
  const next = (bucket[priced.provider] || 0) + sign * priced.costUsd;
  if (next <= 0) delete bucket[priced.provider];
  else bucket[priced.provider] = Math.round(next * 1e6) / 1e6;
  if (Object.keys(bucket).length === 0) delete days[priced.dateKey];
}
function cloneClaudeDays(daysLike) {
  const out = {};
  for (const [dateKey2, provs] of Object.entries(daysLike || {})) {
    if (!provs || typeof provs !== "object") continue;
    out[dateKey2] = { ...provs };
  }
  return out;
}
function createClaudeModelInterner() {
  const models = /* @__PURE__ */ new Map();
  return (raw) => {
    let name = models.get(raw);
    if (name === void 0) {
      name = detachString(raw);
      models.set(name, name);
    }
    return name;
  };
}
function parseClaudeUsageLine(buf, minEpochMs, internModel) {
  if (buf.indexOf(CLAUDE_OUTPUT_MARKER) === -1) return null;
  const line = buf.toString("latin1");
  const outM = RE_OUTPUT.exec(line);
  if (!outM) return null;
  const modelM = RE_MODEL.exec(line);
  const tsM = RE_TIMESTAMP.exec(line);
  if (!modelM || !tsM) return null;
  const epochMs = Date.parse(tsM[1]);
  if (!Number.isFinite(epochMs) || epochMs < minEpochMs) return null;
  const out = Number(outM[1]) || 0;
  const inp = Number(RE_INPUT.exec(line)?.[1] || 0);
  const cr = Number(RE_CACHE_READ.exec(line)?.[1] || 0);
  const cw = Number(RE_CACHE_WRITE.exec(line)?.[1] || 0);
  const idM = RE_MSG_ID.exec(line);
  return {
    id: idM ? detachString(idM[1]) : null,
    turn: { model: internModel(modelM[1]), epochMs, inp, cr, cw, out }
  };
}
async function scanSingleClaudeJsonl(filePath, minEpochMs, timeZone) {
  const internModel = createClaudeModelInterner();
  const byMsgId = /* @__PURE__ */ new Map();
  const anonTurns = [];
  const offset = await forEachLineBuffer(filePath, 0, (buf) => {
    const parsed = parseClaudeUsageLine(buf, minEpochMs, internModel);
    if (!parsed) return;
    if (parsed.id) {
      const prev = byMsgId.get(parsed.id);
      if (!prev || parsed.turn.out >= prev.out) byMsgId.set(parsed.id, parsed.turn);
    } else {
      anonTurns.push(parsed.turn);
    }
  });
  const days = {};
  for (const turn of [...byMsgId.values(), ...anonTurns]) addTurnCost(days, turn, timeZone, 1);
  return { days, offset };
}
var CLAUDE_TAIL_CONTEXT_BYTES = 4 * 1024 * 1024;
async function scanClaudeTail(filePath, cached, minEpochMs, timeZone) {
  const internModel = createClaudeModelInterner();
  const offset = cached.offset;
  const contextById = /* @__PURE__ */ new Map();
  const contextStart = Math.max(0, offset - CLAUDE_TAIL_CONTEXT_BYTES);
  await forEachLineBuffer(
    filePath,
    contextStart,
    (buf) => {
      const parsed = parseClaudeUsageLine(buf, 0, internModel);
      if (!parsed?.id) return;
      const prev = contextById.get(parsed.id);
      if (!prev || parsed.turn.out >= prev.out) contextById.set(parsed.id, parsed.turn);
    },
    { skipPartialFirst: contextStart > 0, stopOffset: offset }
  );
  const days = cloneClaudeDays(cached.days);
  const nextOffset = await forEachLineBuffer(filePath, offset, (buf) => {
    const parsed = parseClaudeUsageLine(buf, minEpochMs, internModel);
    if (!parsed) return;
    if (!parsed.id) {
      addTurnCost(days, parsed.turn, timeZone, 1);
      return;
    }
    const prev = contextById.get(parsed.id);
    if (!prev) {
      contextById.set(parsed.id, parsed.turn);
      addTurnCost(days, parsed.turn, timeZone, 1);
    } else if (parsed.turn.out >= prev.out) {
      addTurnCost(days, prev, timeZone, -1);
      contextById.set(parsed.id, parsed.turn);
      addTurnCost(days, parsed.turn, timeZone, 1);
    }
  });
  return { days, offset: nextOffset };
}
function createJsonlTreeLister() {
  const trees = /* @__PURE__ */ new Map();
  function dirDepth(root, dir) {
    return dir === root ? 0 : relative(root, dir).split(sep2).length;
  }
  function removeDir(tree, dir) {
    tree.dirs.delete(dir);
    const prefix = `${dir}${sep2}`;
    for (const full of [...tree.files.keys()]) {
      if (full.startsWith(prefix)) tree.files.delete(full);
    }
    for (const child of [...tree.dirs.keys()]) {
      if (child.startsWith(prefix)) removeDir(tree, child);
    }
  }
  async function addFile(tree, root, full) {
    if (tree.files.has(full)) return;
    try {
      const st = await stat(full);
      tree.files.set(full, {
        rel: relative(root, full),
        mtimeMs: Math.floor(st.mtimeMs),
        size: st.size,
        ino: st.ino
      });
    } catch {
    }
  }
  async function addDirContents(tree, root, dir) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join4(dir, entry.name);
      if (entry.isDirectory()) {
        if (dirDepth(root, full) > 3 || tree.dirs.has(full)) continue;
        try {
          const st = await stat(full);
          tree.dirs.set(full, st.mtimeMs);
        } catch {
          continue;
        }
        await addDirContents(tree, root, full);
      } else if (entry.isFile() && entry.name.endsWith(".jsonl")) {
        await addFile(tree, root, full);
      }
    }
  }
  async function refreshDir(tree, root, dir) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const names = /* @__PURE__ */ new Set();
    for (const entry of entries) {
      const full = join4(dir, entry.name);
      names.add(full);
      if (entry.isDirectory()) {
        if (dirDepth(root, full) > 3 || tree.dirs.has(full)) continue;
        try {
          const st = await stat(full);
          tree.dirs.set(full, st.mtimeMs);
        } catch {
          continue;
        }
        await addDirContents(tree, root, full);
      } else if (entry.isFile() && entry.name.endsWith(".jsonl")) {
        await addFile(tree, root, full);
      }
    }
    for (const full of [...tree.files.keys()]) {
      if (dirname(full) === dir && !names.has(full)) tree.files.delete(full);
    }
    for (const child of [...tree.dirs.keys()]) {
      if (dirname(child) === dir && !names.has(child)) removeDir(tree, child);
    }
  }
  async function listRecent(root, cutoffMs) {
    let tree = trees.get(root);
    if (!tree) {
      tree = { dirs: /* @__PURE__ */ new Map(), files: /* @__PURE__ */ new Map() };
      trees.set(root, tree);
    }
    let rootStat = null;
    try {
      rootStat = await stat(root);
    } catch {
    }
    if (!rootStat || !rootStat.isDirectory()) {
      trees.delete(root);
      return [];
    }
    if (!tree.dirs.has(root)) {
      tree.dirs.set(root, rootStat.mtimeMs);
      await addDirContents(tree, root, root);
    } else {
      if (tree.dirs.get(root) !== rootStat.mtimeMs) {
        tree.dirs.set(root, rootStat.mtimeMs);
        await refreshDir(tree, root, root);
      }
      for (const dir of [...tree.dirs.keys()]) {
        if (dir === root) continue;
        let st;
        try {
          st = await stat(dir);
        } catch {
          removeDir(tree, dir);
          continue;
        }
        if (!st.isDirectory()) {
          removeDir(tree, dir);
          continue;
        }
        if (st.mtimeMs !== tree.dirs.get(dir)) {
          tree.dirs.set(dir, st.mtimeMs);
          await refreshDir(tree, root, dir);
        }
      }
    }
    const found = [];
    for (const [full, meta] of tree.files) {
      let st;
      try {
        st = await stat(full);
      } catch {
        tree.files.delete(full);
        continue;
      }
      meta.mtimeMs = Math.floor(st.mtimeMs);
      meta.size = st.size;
      meta.ino = st.ino;
      if (meta.mtimeMs >= cutoffMs && meta.size > 0) {
        found.push({ full, rel: meta.rel, mtimeMs: meta.mtimeMs, size: meta.size, ino: meta.ino });
      }
    }
    found.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return found;
  }
  return { listRecent };
}
async function listRecentOmpFiles(lister, ompRoot, cutoffMs) {
  const roots = [join4(ompRoot, "agent", "sessions")];
  try {
    const profiles = await readdir(join4(ompRoot, "profiles"), { withFileTypes: true });
    for (const entry of profiles) {
      if (entry.isDirectory()) roots.push(join4(ompRoot, "profiles", entry.name, "agent", "sessions"));
    }
  } catch {
  }
  const found = [];
  for (const root of roots) {
    const files = await lister.listRecent(root, cutoffMs);
    for (const f of files) {
      found.push({ ...f, rel: `omp:${relative(ompRoot, f.full)}` });
    }
  }
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return found;
}
var OMP_USAGE_MARKER = '"usage":{';
function parseOmpUsageLine(line, minEpochMs) {
  if (!line.includes(OMP_USAGE_MARKER)) return null;
  let parsed;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  let usage;
  let model;
  let provider;
  let tsRaw;
  if (parsed.type === "message") {
    const msg = parsed.message;
    if (!msg || typeof msg !== "object" || msg.role !== "assistant") return null;
    usage = msg.usage;
    model = msg.model;
    provider = msg.provider;
    tsRaw = parsed.timestamp ?? msg.timestamp;
  } else if (parsed.type === "model_usage") {
    usage = parsed.usage;
    model = parsed.model;
    provider = parsed.provider;
    tsRaw = parsed.timestamp;
  } else {
    return null;
  }
  if (!usage || typeof usage !== "object" || typeof model !== "string" || !model) return null;
  const epochMs = typeof tsRaw === "string" ? Date.parse(tsRaw) : typeof tsRaw === "number" ? tsRaw : NaN;
  if (!Number.isFinite(epochMs) || epochMs < minEpochMs) return null;
  const num = (value) => typeof value === "number" && Number.isFinite(value) ? value : 0;
  const cost = usage.cost && typeof usage.cost === "object" ? usage.cost : {};
  return {
    id: typeof parsed.id === "string" ? parsed.id : null,
    model,
    provider: typeof provider === "string" ? provider : null,
    epochMs,
    inp: num(usage.input),
    out: num(usage.output),
    cr: num(usage.cacheRead),
    cw: num(usage.cacheWrite),
    recordedCost: num(cost.total)
  };
}
function buildOmpModelCosts(payload) {
  const costs = /* @__PURE__ */ new Map();
  const models = Array.isArray(payload?.models) ? payload.models : [];
  for (const item of models) {
    if (!item || typeof item !== "object" || typeof item.provider !== "string" || typeof item.id !== "string" || !item.cost || typeof item.cost !== "object") {
      continue;
    }
    const num = (value) => typeof value === "number" && Number.isFinite(value) ? value : 0;
    costs.set(`${item.provider}\0${item.id}`, {
      input: num(item.cost.input),
      output: num(item.cost.output),
      cacheRead: num(item.cost.cacheRead),
      cacheWrite: num(item.cost.cacheWrite)
    });
  }
  return costs;
}
async function loadOmpModelsFromCli({ homeDir }) {
  const stdout = await runOmpCommand(["models", "--json"], {
    homeDir,
    signal: AbortSignal.timeout(15e3)
  });
  return JSON.parse(stdout);
}
function priceOmpTurn(turn, timeZone, modelCosts) {
  const dateKey2 = dateKeyAt(turn.epochMs, timeZone);
  let costUsd = turn.recordedCost > 0 ? turn.recordedCost : null;
  if (costUsd === null && turn.provider) {
    const unit = modelCosts.get(`${turn.provider}\0${turn.model}`);
    if (unit) {
      costUsd = (turn.inp * unit.input + turn.out * unit.output + turn.cr * unit.cacheRead + turn.cw * unit.cacheWrite) / 1e6;
    }
  }
  if (costUsd === null) {
    const candidates = [turn.model];
    const slash = turn.model.indexOf("/");
    if (slash > 0) candidates.push(turn.model.slice(slash + 1));
    for (const model of candidates) {
      const priced = classifyAndPriceTurn(
        { model, epochMs: turn.epochMs, inp: turn.inp, cr: turn.cr, cw: turn.cw, out: turn.out },
        timeZone
      );
      if (priced && priced.costUsd > 0) {
        costUsd = priced.costUsd;
        break;
      }
    }
  }
  if (costUsd === null || !(costUsd > 0)) return null;
  const provider = ompProviderName(turn.provider) || UNCLASSIFIED_PROVIDER;
  return { provider, costUsd, dateKey: dateKey2, epochMs: turn.epochMs };
}
async function scanSingleOmpJsonl(filePath, minEpochMs, timeZone, modelCosts, bucketCutoffMs = 0) {
  const byId = /* @__PURE__ */ new Map();
  const anonTurns = [];
  const addTurn = (turn) => {
    if (!turn) return;
    if (!turn.id) {
      anonTurns.push(turn);
      return;
    }
    const prev = byId.get(turn.id);
    const total = (t) => t.inp + t.out + t.cr + t.cw;
    if (!prev || total(turn) >= total(prev)) byId.set(turn.id, turn);
  };
  await forEachLineBuffer(filePath, 0, (buf) => {
    if (buf.indexOf(OMP_USAGE_MARKER_BUFFER) === -1) return;
    addTurn(parseOmpUsageLine(buf.toString("utf8"), minEpochMs));
  });
  const days = {};
  const buckets = {};
  for (const turn of [...byId.values(), ...anonTurns]) {
    const priced = priceOmpTurn(turn, timeZone, modelCosts);
    if (!priced) continue;
    if (!days[priced.dateKey]) days[priced.dateKey] = {};
    days[priced.dateKey][priced.provider] = Math.round(((days[priced.dateKey][priced.provider] || 0) + priced.costUsd) * 1e6) / 1e6;
    if (priced.epochMs >= bucketCutoffMs) {
      const key = String(Math.floor(priced.epochMs / WINDOW_BUCKET_MS) * WINDOW_BUCKET_MS);
      const bucket = buckets[key] || (buckets[key] = {});
      bucket[priced.provider] = Math.round(((bucket[priced.provider] || 0) + priced.costUsd) * 1e6) / 1e6;
    }
  }
  return { days, buckets };
}
function parseCodexWindow(win, nowMs) {
  if (!win || typeof win.used_percent !== "number" || !Number.isFinite(win.used_percent)) {
    return null;
  }
  const windowMinutes = typeof win.window_minutes === "number" && Number.isFinite(win.window_minutes) && win.window_minutes > 0 ? win.window_minutes : null;
  const resetsAt = typeof win.resets_at === "number" ? win.resets_at < 1e12 ? win.resets_at * 1e3 : win.resets_at : null;
  if (resetsAt && resetsAt <= nowMs) {
    return { usedPercent: 0, windowMinutes, resetsAt: null };
  }
  return {
    usedPercent: Math.round(Math.min(100, Math.max(0, win.used_percent)) * 10) / 10,
    windowMinutes,
    resetsAt
  };
}
async function readLatestCodexRateLimits(codexHome, nowMs = Date.now()) {
  const sessionsRoot = join4(codexHome, "sessions");
  if (!existsSync2(sessionsRoot)) return null;
  const candidates = [];
  for (let offset = 0; offset < 10; offset += 1) {
    const dt = new Date(nowMs - offset * 864e5);
    const dir = join4(
      sessionsRoot,
      String(dt.getUTCFullYear()),
      String(dt.getUTCMonth() + 1).padStart(2, "0"),
      String(dt.getUTCDate()).padStart(2, "0")
    );
    try {
      const names = await readdir(dir);
      for (const n of names) {
        if (!n.endsWith(".jsonl")) continue;
        const p = join4(dir, n);
        const st = await stat(p);
        candidates.push({ p, mtimeMs: st.mtimeMs });
      }
    } catch {
    }
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  for (const { p } of candidates.slice(0, 8)) {
    try {
      const raw = await readFile(p, "utf8");
      const lines = raw.trim().split("\n");
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        if (!lines[i].includes('"rate_limits"')) continue;
        const ev = JSON.parse(lines[i]);
        const rl = ev?.payload?.rate_limits;
        if (rl?.limit_id !== "codex") continue;
        const primary = parseCodexWindow(rl.primary, nowMs);
        const secondary = parseCodexWindow(rl.secondary, nowMs);
        if (primary || secondary) return { primary, secondary };
      }
    } catch {
    }
  }
  return null;
}
function createUsageLedger({
  homeDir = homedir4(),
  stateDir = join4(homedir4(), ".local", "state", "orca-bot-chat"),
  now = () => Date.now(),
  timeZone = null,
  loadOmpModels = loadOmpModelsFromCli
} = {}) {
  const projectsRoot = join4(homeDir, ".claude", "projects");
  const ompRoot = join4(homeDir, ".omp");
  const cachePath = join4(stateDir, `usage-ledger-v${LEDGER_CACHE_VERSION}.json`);
  const cacheTimeZone = timeZone || resolveLocalTimeZone();
  let fileIndex = {};
  const jsonlLister = createJsonlTreeLister();
  let cacheLoadPromise = null;
  let scanning = false;
  let windowBucketsReady = false;
  let lastRefreshStartedAt = 0;
  let ompModelCosts = null;
  let ompModelCostsAt = 0;
  const OMP_MODEL_COSTS_TTL_MS = 10 * 6e4;
  async function getOmpModelCosts() {
    const nowMs = now();
    if (ompModelCosts && nowMs - ompModelCostsAt < OMP_MODEL_COSTS_TTL_MS) {
      return ompModelCosts;
    }
    try {
      ompModelCosts = buildOmpModelCosts(await loadOmpModels({ homeDir }));
    } catch {
      if (!ompModelCosts) ompModelCosts = /* @__PURE__ */ new Map();
    }
    ompModelCostsAt = nowMs;
    return ompModelCosts;
  }
  function loadCacheOnce() {
    if (!cacheLoadPromise) {
      cacheLoadPromise = (async () => {
        try {
          const raw = JSON.parse(await readFile(cachePath, "utf8"));
          if (raw?.version === LEDGER_CACHE_VERSION && raw.timeZone === cacheTimeZone && raw.files && typeof raw.files === "object") {
            fileIndex = raw.files;
            windowBucketsReady = Object.entries(fileIndex).every(
              ([key, rec]) => !key.startsWith("omp:") || rec && typeof rec === "object" && typeof rec.buckets === "object" && rec.buckets !== null
            );
          }
        } catch {
        }
      })();
    }
    return cacheLoadPromise;
  }
  async function persistCache() {
    try {
      await mkdir(dirname(cachePath), { recursive: true, mode: 448 });
      const tmp = `${cachePath}.${process.pid}.tmp`;
      await writeFile(
        tmp,
        JSON.stringify({ version: LEDGER_CACHE_VERSION, timeZone: cacheTimeZone, files: fileIndex }),
        { mode: 384 }
      );
      await rename(tmp, cachePath);
    } catch {
    }
  }
  async function runBackgroundRefresh() {
    if (scanning) return;
    scanning = true;
    lastRefreshStartedAt = now();
    try {
      await loadCacheOnce();
      const classifierTag = CLASSIFIER_TAG;
      const nowMs = now();
      const cutoffMs = nowMs - (LOOKBACK_DAYS + 2) * 864e5;
      const bucketCutoffMs = nowMs - WINDOW_LOOKBACK_MS;
      const files = await jsonlLister.listRecent(projectsRoot, cutoffMs);
      const ompFiles = await listRecentOmpFiles(jsonlLister, ompRoot, cutoffMs);
      const activeRels = /* @__PURE__ */ new Set([
        ...files.map((f) => f.rel),
        ...ompFiles.map((f) => f.rel)
      ]);
      let dirtyCount = 0;
      let batchStart = Date.now();
      for (const f of files) {
        const cached = fileIndex[f.rel];
        const sameClass = Boolean(cached) && cached.classifierTag === classifierTag;
        if (sameClass && cached.mtimeMs === f.mtimeMs && cached.size === f.size) {
          continue;
        }
        const cachedOffset = sameClass ? typeof cached.offset === "number" ? cached.offset : cached.size : null;
        const canTail = sameClass && typeof cachedOffset === "number" && f.size >= cachedOffset && (typeof cached.ino !== "number" || cached.ino === f.ino);
        const parsed = canTail ? await scanClaudeTail(f.full, { ...cached, offset: cachedOffset }, cutoffMs, timeZone) : await scanSingleClaudeJsonl(f.full, cutoffMs, timeZone);
        fileIndex[f.rel] = {
          mtimeMs: f.mtimeMs,
          size: f.size,
          ino: f.ino,
          offset: parsed.offset,
          days: parsed.days,
          classifierTag
        };
        dirtyCount += 1;
        if (dirtyCount % 120 === 0) {
          await persistCache();
        }
        if (Date.now() - batchStart > 25) {
          await new Promise((r) => setImmediate(r));
          batchStart = Date.now();
        }
      }
      let scanModelCosts = null;
      for (const f of ompFiles) {
        const cached = fileIndex[f.rel];
        const sameClass = Boolean(cached) && cached.classifierTag === classifierTag;
        if (sameClass && cached.mtimeMs === f.mtimeMs && cached.size === f.size) {
          if (typeof cached.buckets === "object" && cached.buckets !== null) continue;
          if (f.mtimeMs < bucketCutoffMs) {
            cached.buckets = {};
            dirtyCount += 1;
            continue;
          }
        }
        if (!scanModelCosts) scanModelCosts = await getOmpModelCosts();
        const parsed = await scanSingleOmpJsonl(
          f.full,
          cutoffMs,
          timeZone,
          scanModelCosts,
          bucketCutoffMs
        );
        fileIndex[f.rel] = {
          mtimeMs: f.mtimeMs,
          size: f.size,
          days: parsed.days,
          buckets: parsed.buckets,
          classifierTag
        };
        dirtyCount += 1;
        if (dirtyCount % 120 === 0) {
          await persistCache();
        }
        if (Date.now() - batchStart > 25) {
          await new Promise((r) => setImmediate(r));
          batchStart = Date.now();
        }
      }
      for (const rel of Object.keys(fileIndex)) {
        if (!activeRels.has(rel)) {
          delete fileIndex[rel];
          dirtyCount += 1;
        }
      }
      for (const rec of Object.values(fileIndex)) {
        if (!rec || typeof rec.buckets !== "object" || rec.buckets === null) continue;
        let pruned = false;
        for (const key of Object.keys(rec.buckets)) {
          if (Number(key) < bucketCutoffMs) {
            delete rec.buckets[key];
            pruned = true;
          }
        }
        if (pruned) dirtyCount += 1;
      }
      if (dirtyCount > 0) {
        await persistCache();
      }
      windowBucketsReady = true;
    } finally {
      scanning = false;
    }
  }
  function computeSnapshot(nowMs, externalDailyByProvider = {}) {
    const dateKeys = localDateKeys(nowMs, LOOKBACK_DAYS, timeZone);
    const keySet = new Set(dateKeys);
    const dayMap = new Map(dateKeys.map((k) => [k, {}]));
    for (const rec of Object.values(fileIndex)) {
      if (rec?.days) {
        for (const [dKey, provObj] of Object.entries(rec.days)) {
          for (const [prov, val] of Object.entries(provObj || {})) {
            if (typeof val !== "number" || !Number.isFinite(val)) continue;
            if (keySet.has(dKey)) {
              const bucket = dayMap.get(dKey);
              bucket[prov] = (bucket[prov] || 0) + val;
            }
          }
        }
      }
    }
    for (const [provName, perDay] of Object.entries(externalDailyByProvider || {})) {
      for (const [dKey, usd] of Object.entries(perDay || {})) {
        if (!keySet.has(dKey) || typeof usd !== "number" || !Number.isFinite(usd)) continue;
        const bucket = dayMap.get(dKey);
        bucket[provName] = usd;
      }
    }
    const days = dateKeys.map((date) => {
      const rawByProv = dayMap.get(date) || {};
      const byProvider = {};
      let totalUsd = 0;
      for (const [p, v] of Object.entries(rawByProv)) {
        const rounded = Math.round(v * 100) / 100;
        if (rounded > 0) {
          byProvider[p] = rounded;
          totalUsd += v;
        }
      }
      return {
        date,
        totalUsd: Math.round(totalUsd * 100) / 100,
        byProvider
      };
    });
    const todayKey = dateKeys[dateKeys.length - 1];
    const yesterdayKey = dateKeys[dateKeys.length - 2];
    const todayEntry = days[days.length - 1] || { totalUsd: 0, byProvider: {} };
    const yesterdayEntry = days[days.length - 2] || { totalUsd: 0, byProvider: {} };
    const total28dUsd = Math.round(days.reduce((s, d) => s + d.totalUsd, 0) * 100) / 100;
    return {
      indexing: scanning,
      todayKey,
      yesterdayKey,
      dailyUsage: {
        todayUsd: todayEntry.totalUsd,
        yesterdayUsd: yesterdayEntry.totalUsd,
        total28dUsd,
        days
      }
    };
  }
  function getWindowSpend(provider, fromMs, toMs) {
    if (!windowBucketsReady) return null;
    if (!provider || !Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) {
      return 0;
    }
    const firstBucket = Math.floor(fromMs / WINDOW_BUCKET_MS) * WINDOW_BUCKET_MS;
    let total = 0;
    for (const rec of Object.values(fileIndex)) {
      const buckets = rec?.buckets;
      if (!buckets || typeof buckets !== "object") continue;
      for (const [key, byProvider] of Object.entries(buckets)) {
        const start = Number(key);
        if (!Number.isFinite(start) || start < firstBucket || start >= toMs) continue;
        const value = byProvider?.[provider];
        if (typeof value === "number" && Number.isFinite(value)) total += value;
      }
    }
    return total;
  }
  return {
    warmUp() {
      return runBackgroundRefresh();
    },
    getWindowSpend,
    async getSnapshot({ nowMs = now(), fresh = false, externalDailyByProvider = {} } = {}) {
      await loadCacheOnce();
      if (fresh || nowMs - lastRefreshStartedAt > 2e4) {
        void runBackgroundRefresh();
        if (Object.keys(fileIndex).length === 0) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }
      return computeSnapshot(nowMs, externalDailyByProvider);
    }
  };
}

// server/usageFetch.mjs
import { chmod, mkdir as mkdir2, readFile as readFile2, rename as rename2, writeFile as writeFile2 } from "node:fs/promises";
import { homedir as homedir5 } from "node:os";
import { dirname as dirname2, join as join5 } from "node:path";
var DEFAULT_STATE_DIR = join5(homedir5(), ".local", "state", "orca-bot-chat");
var DEFAULT_TIMEOUT_MS2 = 4e3;
var DEFAULT_TTL_MS = 6e4;
var DEFAULT_RETRY_AFTER_MS = 6e4;
var FAILURE_BACKOFF_MS = [3e4, 6e4, 12e4, 3e5];
var STATE_VERSION = 1;
var UsageFetchError = class extends Error {
  constructor(kind, { status = 0, retryAfterMs = null } = {}) {
    super(kind);
    this.name = "UsageFetchError";
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
};
function parseRetryAfter(value, nowMs) {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1e3);
  const dateMs = Date.parse(value);
  if (Number.isFinite(dateMs)) return Math.max(0, dateMs - nowMs);
  return null;
}
function normalizeError(err, signal) {
  if (err instanceof UsageFetchError) return err;
  if (signal?.aborted || err?.name === "AbortError" || err?.name === "TimeoutError" || /timed? ?out/i.test(String(err?.message || ""))) {
    return new UsageFetchError("timeout");
  }
  return new UsageFetchError("network");
}
function reasonFor(err) {
  if (!err) return "invalid";
  if (err.kind === "http" || err.kind === "login" || err.kind === "rate-limit") {
    return err.status ? `http_${err.status}` : err.kind;
  }
  return err.kind || "invalid";
}
function makeRequestJson({ fetchImpl, signal, now, retryAfterFallbackMs }) {
  return async function requestJson(url, options = {}) {
    const headers = { Accept: "application/json", ...options.headers || {} };
    const requestSignal = options.signal && typeof AbortSignal.any === "function" ? AbortSignal.any([signal, options.signal]) : signal;
    let resp;
    try {
      resp = await fetchImpl(url, { headers, signal: requestSignal });
    } catch (err) {
      throw normalizeError(err, signal);
    }
    if (!resp || typeof resp !== "object") throw new UsageFetchError("invalid");
    const ok = typeof resp.ok === "boolean" ? resp.ok : typeof resp.status === "number" ? resp.status >= 200 && resp.status < 300 : true;
    if (!ok) {
      const status = typeof resp.status === "number" ? resp.status : 0;
      if (status === 401 || status === 403) throw new UsageFetchError("login", { status });
      if (status === 429) {
        const header = typeof resp.headers?.get === "function" ? resp.headers.get("retry-after") : null;
        const retryAfterMs = parseRetryAfter(header, now()) ?? retryAfterFallbackMs;
        throw new UsageFetchError("rate-limit", { status, retryAfterMs });
      }
      throw new UsageFetchError("http", { status });
    }
    try {
      return await resp.json();
    } catch (err) {
      if (signal.aborted) throw new UsageFetchError("timeout");
      if (err instanceof SyntaxError) throw new UsageFetchError("invalid");
      throw new UsageFetchError("network");
    }
  };
}
async function runLoadOnce(load, { fetchImpl, timeoutMs, now, previous, retryAfterFallbackMs }) {
  const controller = new AbortController();
  const timeout = Promise.withResolvers();
  const timer = setTimeout(() => {
    controller.abort();
    timeout.reject(new UsageFetchError("timeout"));
  }, timeoutMs);
  const requestJson = makeRequestJson({
    fetchImpl,
    signal: controller.signal,
    now,
    retryAfterFallbackMs
  });
  const running = Promise.resolve().then(
    () => load({ requestJson, signal: controller.signal, now, previous })
  );
  try {
    const value = await Promise.race([running, timeout.promise]);
    if (value === void 0) throw new UsageFetchError("invalid");
    return value;
  } catch (err) {
    throw normalizeError(err, controller.signal);
  } finally {
    clearTimeout(timer);
    if (!controller.signal.aborted) controller.abort();
  }
}
async function waitAtMost(promise, ms) {
  const delay = Promise.withResolvers();
  const timer = setTimeout(delay.resolve, ms);
  try {
    await Promise.race([promise, delay.promise]);
  } finally {
    clearTimeout(timer);
  }
}
function safeFileName(id) {
  return String(id).replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "_").slice(0, 80);
}
function createUsageService({
  id,
  name = id,
  stateDir = DEFAULT_STATE_DIR,
  persist = true,
  toStored = null,
  now = () => Date.now(),
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS2,
  ttlMs = DEFAULT_TTL_MS,
  retryAfterFallbackMs = DEFAULT_RETRY_AFTER_MS,
  log = (line) => console.log(line)
} = {}) {
  if (!id) throw new Error("usage service id is required");
  const filePath = join5(stateDir, `usage-${safeFileName(id)}.json`);
  const record = { value: null, updatedAt: null };
  let failure = null;
  let consecutiveFailures = 0;
  let retryAt = 0;
  let nextAttemptAt = 0;
  let fetching = false;
  let inFlight = null;
  const ready = (async () => {
    if (!persist) return;
    try {
      const raw = JSON.parse(await readFile2(filePath, "utf8"));
      if (raw?.version === STATE_VERSION && typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt) && raw.value && typeof raw.value === "object") {
        record.value = raw.value;
        record.updatedAt = raw.updatedAt;
      }
    } catch {
    }
  })();
  function snapshot() {
    const nowMs = now();
    return {
      value: record.value,
      updatedAt: record.updatedAt,
      fetching,
      error: failure?.kind === "login" ? "login" : null,
      failureKind: failure?.kind ?? null,
      retryAt: retryAt > nowMs ? retryAt : null
    };
  }
  async function persistValue(value) {
    if (!persist) return;
    let stored = value;
    if (typeof toStored === "function") stored = toStored(value);
    if (stored === null || stored === void 0) return;
    try {
      await mkdir2(dirname2(filePath), { recursive: true, mode: 448 });
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      await writeFile2(
        tmp,
        JSON.stringify({ version: STATE_VERSION, updatedAt: record.updatedAt, value: stored }),
        { mode: 384 }
      );
      await chmod(tmp, 384);
      await rename2(tmp, filePath);
    } catch {
    }
  }
  function writeLog(reason, elapsedMs) {
    try {
      log(JSON.stringify({ service: name, reason, elapsed_ms: Math.max(0, Math.round(elapsedMs)) }));
    } catch {
    }
  }
  async function runFetch(load) {
    const startedAt = now();
    const startedMs = Date.now();
    try {
      const value = await runLoadOnce(load, {
        fetchImpl,
        timeoutMs,
        now,
        previous: record.value,
        retryAfterFallbackMs
      });
      record.value = value;
      record.updatedAt = now();
      failure = null;
      consecutiveFailures = 0;
      retryAt = 0;
      nextAttemptAt = startedAt + ttlMs;
      await persistValue(value);
      writeLog("ok", Date.now() - startedMs);
      return;
    } catch (err) {
      const lastError = err instanceof UsageFetchError ? err : normalizeError(err, null);
      writeLog(reasonFor(lastError), Date.now() - startedMs);
      failure = lastError;
      consecutiveFailures += 1;
      const backoffMs = FAILURE_BACKOFF_MS[Math.min(consecutiveFailures - 1, FAILURE_BACKOFF_MS.length - 1)];
      const failedAt = now();
      if (failure.kind === "rate-limit") {
        const retryAfterMs = failure.retryAfterMs ?? retryAfterFallbackMs;
        const delayMs = Math.max(retryAfterMs, backoffMs);
        retryAt = failedAt + delayMs;
        nextAttemptAt = retryAt;
      } else {
        retryAt = 0;
        nextAttemptAt = failedAt + backoffMs;
      }
    }
  }
  function startFetch(load) {
    fetching = true;
    const tracked = runFetch(load).catch(() => {
    }).finally(() => {
      if (inFlight === tracked) {
        inFlight = null;
        fetching = false;
      }
    });
    inFlight = tracked;
  }
  async function read({ load: loadFn, force = false, waitMs = 0 } = {}) {
    await ready;
    if (typeof loadFn === "function" && !inFlight) {
      const nowMs = now();
      const cooling = failure?.kind === "rate-limit" && retryAt > nowMs;
      if (!cooling && (force || nowMs >= nextAttemptAt)) startFetch(loadFn);
    }
    if (waitMs > 0 && inFlight) await waitAtMost(inFlight, waitMs);
    return snapshot();
  }
  async function idle() {
    await ready;
    if (inFlight) {
      try {
        await inFlight;
      } catch {
      }
    }
  }
  return { read, idle };
}

// server/providerUsage.mjs
var GRACE_MS = 300;
var FRESH_WAIT_MS = 2800;
var DAY_MS = 864e5;
var WINDOW_LABELS_BY_MINUTES = /* @__PURE__ */ new Map([
  [300, "5h window"],
  [10080, "Weekly"],
  [43200, "30d window"]
]);
function isRecord(val) {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}
function resolvePlanOverride(plans, def) {
  if (!isRecord(plans)) return null;
  const wanted = new Set(
    [def.name, def.key, def.id].filter((value) => typeof value === "string").map((value) => value.toLowerCase())
  );
  for (const [name, value] of Object.entries(plans)) {
    if (isRecord(value) && wanted.has(name.toLowerCase())) return value;
  }
  return null;
}
function clampPct(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  return Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
}
function parseIsoMs(val) {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) {
    return val < 1e12 ? val * 1e3 : val;
  }
  if (typeof val === "string" && val.trim()) {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}
async function readJsonOrNull(filePath) {
  try {
    const txt = await readFile3(filePath, "utf8");
    return JSON.parse(txt);
  } catch {
    return null;
  }
}
async function readDotEnvOrEmpty(filePath) {
  try {
    const txt = await readFile3(filePath, "utf8");
    const env = {};
    for (const rawLine of txt.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (val.startsWith('"') && val.endsWith('"') || val.startsWith("'") && val.endsWith("'")) {
        val = val.slice(1, -1);
      }
      if (key && val) env[key] = val;
    }
    return env;
  } catch {
    return {};
  }
}
function extractPiKey(authJson, provider) {
  if (!isRecord(authJson)) return null;
  const entry = authJson[provider];
  if (!isRecord(entry) || entry.type !== "api_key") return null;
  const key = typeof entry.key === "string" ? entry.key.trim() : "";
  if (!key || key.startsWith("!") || key.includes("$")) return null;
  return key;
}
function bearerHeaders(apiKey, extra = {}) {
  return { Authorization: `Bearer ${apiKey}`, ...extra };
}
function parseOpenKodoUsage(b, nowMs) {
  const windows = [];
  if (typeof b.window_5h_used_pct === "number") {
    windows.push({
      id: "5h",
      label: "5h window",
      usedPercent: clampPct(b.window_5h_used_pct),
      resetsAt: parseIsoMs(b.resets_5h_at),
      windowMinutes: 300
    });
  }
  if (typeof b.window_7d_used_pct === "number") {
    windows.push({
      id: "weekly",
      label: "7d window",
      usedPercent: clampPct(b.window_7d_used_pct),
      resetsAt: parseIsoMs(b.resets_7d_at),
      windowMinutes: 10080
    });
  }
  if (typeof b.plan_used_pct === "number") {
    const periodEnd = parseIsoMs(b.period_end);
    windows.push({
      id: "monthly",
      label: "Monthly",
      usedPercent: clampPct(b.plan_used_pct),
      resetsAt: periodEnd !== null && periodEnd - nowMs > 32 * DAY_MS ? null : periodEnd,
      windowMinutes: null
    });
  }
  const remUsd = typeof b.credits_remaining_micros === "number" ? Math.round(b.credits_remaining_micros / 1e6 * 100) / 100 : null;
  const limUsd = typeof b.credits_included_micros === "number" ? Math.round(b.credits_included_micros / 1e6 * 100) / 100 : null;
  return {
    plan: typeof b.plan === "string" ? b.plan : null,
    note: null,
    windows,
    creditsRemainingUsd: remUsd,
    creditsLimitUsd: limUsd
  };
}
async function loadOpenKodoValue({ apiKey, requestJson, now }) {
  const body = await requestJson("https://api.openkodo.ai/api/plugin/usage", {
    headers: bearerHeaders(apiKey)
  });
  if (!isRecord(body)) throw new UsageFetchError("invalid");
  return parseOpenKodoUsage(body, now());
}
async function loadCommandCodeValue({ apiKey, requestJson }) {
  const base = "https://api.commandcode.ai";
  const headers = bearerHeaders(apiKey);
  let orgId = null;
  try {
    const who = await requestJson(`${base}/alpha/whoami?limits=1`, { headers });
    orgId = isRecord(who) && isRecord(who.org) && typeof who.org.id === "string" ? who.org.id : null;
  } catch (err) {
    if (err instanceof UsageFetchError && (err.kind === "login" || err.kind === "rate-limit" || err.kind === "timeout" || err.kind === "network")) {
      throw err;
    }
  }
  const q = orgId ? `?orgId=${encodeURIComponent(orgId)}` : "";
  const [credBody, subBody, sumBody] = await Promise.all([
    requestJson(`${base}/v1/billing/credits${q}`, { headers }),
    requestJson(`${base}/alpha/billing/subscriptions${q}`, { headers }).catch(() => null),
    requestJson(`${base}/v1/usage/summary${q}`, { headers }).catch(() => null)
  ]);
  if (!isRecord(credBody)) throw new UsageFetchError("invalid");
  let plan = null;
  let periodEndMs = null;
  if (isRecord(subBody) && isRecord(subBody.data)) {
    const rawPlan = String(subBody.data.planId || "");
    plan = rawPlan.startsWith("individual-") ? rawPlan.slice("individual-".length).toUpperCase() : rawPlan ? rawPlan.toUpperCase() : null;
    periodEndMs = parseIsoMs(subBody.data.currentPeriodEnd);
  }
  const windows = [];
  const lim = credBody.windowLimits;
  if (isRecord(lim) && lim.limited !== false) {
    for (const [field, id, label] of [
      ["fiveHour", "5h", "5h window"],
      ["weekly", "weekly", "Weekly"]
    ]) {
      const w = lim[field];
      if (isRecord(w) && typeof w.used === "number" && typeof w.cap === "number" && w.cap > 0) {
        windows.push({
          id,
          label,
          usedPercent: clampPct(w.used / w.cap * 100),
          resetsAt: parseIsoMs(w.resetAt),
          windowMinutes: id === "5h" ? 300 : 10080
        });
      }
    }
  }
  let remUsd = null;
  let monthlyRem = null;
  if (isRecord(credBody.credits)) {
    let sum = 0;
    let any = false;
    for (const k of ["monthlyCredits", "purchasedCredits", "freeCredits"]) {
      if (typeof credBody.credits[k] === "number" && Number.isFinite(credBody.credits[k])) {
        sum += credBody.credits[k];
        any = true;
      }
    }
    if (any) remUsd = Math.round(sum * 100) / 100;
    if (typeof credBody.credits.monthlyCredits === "number") {
      monthlyRem = credBody.credits.monthlyCredits;
    }
  }
  const spentMonthly = isRecord(sumBody) && typeof sumBody.totalMonthlyCredits === "number" ? sumBody.totalMonthlyCredits : null;
  const inferredPool = monthlyRem !== null && spentMonthly !== null ? Math.round(monthlyRem + spentMonthly) : null;
  if (inferredPool && inferredPool > 0 && monthlyRem !== null) {
    const usedMonthly = Math.max(0, inferredPool - monthlyRem);
    windows.push({
      id: "monthly",
      label: "Monthly",
      usedPercent: clampPct(usedMonthly / inferredPool * 100),
      resetsAt: periodEndMs,
      windowMinutes: null
    });
  }
  return {
    plan: plan || null,
    note: null,
    windows,
    creditsRemainingUsd: remUsd,
    creditsLimitUsd: inferredPool
  };
}
async function loadOpenCodeGoValue({ apiKey, requestJson }) {
  const headers = bearerHeaders(apiKey);
  let body;
  try {
    body = await requestJson("https://opencode.ai/zen/go/v1/usage", { headers });
  } catch (err) {
    const wrongPath = err instanceof UsageFetchError && err.kind === "http" && (err.status === 400 || err.status === 404);
    if (!wrongPath) throw err;
    body = await requestJson("https://opencode.ai/inference/go/v1/usage", { headers });
  }
  if (!isRecord(body)) throw new UsageFetchError("invalid");
  const usage = isRecord(body.usage) ? body.usage : body;
  const windows = [];
  for (const [k, entry] of Object.entries(usage)) {
    if (!isRecord(entry)) continue;
    const pct = typeof entry.usedPercent === "number" ? entry.usedPercent : typeof entry.percent === "number" ? entry.percent : typeof entry.used === "number" && typeof entry.limit === "number" && entry.limit > 0 ? entry.used / entry.limit * 100 : null;
    if (pct !== null) {
      const fiveHour = k === "fiveHour" || k === "5h" || k === "session" || k === "rolling";
      const weekly = k === "weekly" || k === "7d";
      const monthly = k === "monthly" || k === "30d";
      windows.push({
        id: k,
        label: fiveHour ? "5h window" : weekly ? "Weekly" : monthly ? "Monthly" : k,
        usedPercent: clampPct(pct),
        resetsAt: parseIsoMs(entry.resetsAt ?? entry.resetAt),
        windowMinutes: fiveHour ? 300 : weekly ? 10080 : monthly ? 43200 : null
      });
    }
  }
  return {
    plan: null,
    note: null,
    windows,
    creditsRemainingUsd: null,
    creditsLimitUsd: null
  };
}
function buildOllamaValue({ body7d, body30d, cooldownUntilMs, timeZone = null }) {
  const used7dUsd = body7d && typeof body7d.totals.usage_usd === "number" ? Math.round(body7d.totals.usage_usd * 100) / 100 : null;
  const used30dUsd = body30d && typeof body30d.totals.usage_usd === "number" ? Math.round(body30d.totals.usage_usd * 100) / 100 : null;
  const dailyBuckets = {};
  const rawBuckets = Array.isArray(body30d?.buckets) ? body30d.buckets : Array.isArray(body7d?.buckets) ? body7d.buckets : [];
  for (const b of rawBuckets) {
    if (!isRecord(b) || typeof b.from !== "string" || typeof b.usage_usd !== "number") continue;
    const ms = Date.parse(b.from);
    if (!Number.isFinite(ms)) continue;
    const untilMs = typeof b.until === "string" ? Date.parse(b.until) : NaN;
    const anchorMs = Number.isFinite(untilMs) && untilMs > ms ? ms + (untilMs - ms) / 2 : ms;
    const key = dateKeyAt(anchorMs, timeZone);
    dailyBuckets[key] = Math.round(((dailyBuckets[key] || 0) + b.usage_usd) * 100) / 100;
  }
  const windows = [];
  if (used7dUsd !== null) {
    windows.push({
      id: "7d",
      label: `7d spend ($${used7dUsd.toFixed(2)})`,
      usedPercent: null,
      resetsAt: null,
      windowMinutes: null
    });
  }
  if (used30dUsd !== null) {
    windows.push({
      id: "monthly",
      label: `30d spend ($${used30dUsd.toFixed(2)})`,
      usedPercent: null,
      resetsAt: null,
      windowMinutes: null
    });
  }
  if (cooldownUntilMs) {
    windows.push({
      id: "cooldown",
      label: "Limit reached",
      usedPercent: 100,
      resetsAt: cooldownUntilMs,
      windowMinutes: null
    });
  }
  return {
    plan: null,
    note: null,
    windows,
    creditsRemainingUsd: null,
    creditsLimitUsd: null,
    dailyBuckets
  };
}
async function loadOllamaValue({ apiKey, cooldownUntilMs, requestJson, timeZone = null }) {
  const headers = bearerHeaders(apiKey);
  const results = await Promise.allSettled([
    requestJson("https://ollama.com/api/usage", { headers }),
    requestJson("https://ollama.com/api/usage?range=30d", { headers })
  ]);
  const validBody = (result2) => {
    if (result2.status !== "fulfilled") return null;
    const body = result2.value;
    return isRecord(body) && isRecord(body.totals) ? body : null;
  };
  const body7d = validBody(results[0]);
  const body30d = validBody(results[1]);
  if (!body30d && !body7d) {
    const errors = results.filter((r) => r.status === "rejected").map((r) => r.reason).filter((e) => e instanceof UsageFetchError);
    const preferred = errors.find((e) => e.kind === "login") || errors.find((e) => e.kind === "rate-limit") || errors[0];
    throw preferred || new UsageFetchError("invalid");
  }
  return buildOllamaValue({ body7d, body30d, cooldownUntilMs, timeZone });
}
function ompUsedFraction(amount) {
  if (!isRecord(amount)) return null;
  const num = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
  const usedFraction = num(amount.usedFraction);
  if (usedFraction !== null) return usedFraction;
  const used = num(amount.used);
  const limit = num(amount.limit);
  if (used !== null && limit !== null && limit > 0) return used / limit;
  if (amount.unit === "percent" && used !== null) return used / 100;
  const remainingFraction = num(amount.remainingFraction);
  if (remainingFraction !== null) return Math.max(0, 1 - remainingFraction);
  return null;
}
function parseOmpUsageValue(payload) {
  if (!isRecord(payload) || !Array.isArray(payload.reports)) {
    throw new UsageFetchError("invalid");
  }
  const byProvider = /* @__PURE__ */ new Map();
  for (const report of payload.reports) {
    if (!isRecord(report) || typeof report.provider !== "string" || !Array.isArray(report.limits)) {
      continue;
    }
    const name = ompProviderName(report.provider);
    if (!name) continue;
    let entry = byProvider.get(report.provider);
    if (!entry) {
      entry = { provider: report.provider, name, plan: null, windows: /* @__PURE__ */ new Map() };
      byProvider.set(report.provider, entry);
    }
    const meta = isRecord(report.metadata) ? report.metadata : null;
    if (!entry.plan && meta && typeof meta.subscriptionPlan === "string" && meta.subscriptionPlan.trim()) {
      entry.plan = meta.subscriptionPlan.trim();
    }
    for (const limit of report.limits) {
      if (!isRecord(limit)) continue;
      const fraction = ompUsedFraction(limit.amount);
      if (fraction === null) continue;
      const win = isRecord(limit.window) ? limit.window : {};
      const scope = isRecord(limit.scope) ? limit.scope : {};
      const windowId = typeof win.id === "string" && win.id || typeof scope.windowId === "string" && scope.windowId || null;
      if (!windowId) continue;
      const durationMs = typeof win.durationMs === "number" && Number.isFinite(win.durationMs) && win.durationMs > 0 ? win.durationMs : null;
      const windowMinutes = durationMs !== null ? durationMs / 6e4 : null;
      const fallbackLabel = typeof win.label === "string" && win.label.trim() ? win.label.trim() : "Usage window";
      const label = windowMinutes !== null && WINDOW_LABELS_BY_MINUTES.get(windowMinutes) || fallbackLabel;
      const candidate = {
        id: windowId,
        label,
        usedPercent: clampPct(Math.max(0, fraction) * 100),
        resetsAt: parseIsoMs(win.resetsAt),
        windowMinutes
      };
      const key = durationMs !== null ? `d:${durationMs}` : `w:${windowId}`;
      const previous = entry.windows.get(key);
      if (!previous || candidate.usedPercent > previous.usedPercent) {
        entry.windows.set(key, candidate);
      }
    }
  }
  const providers = [];
  for (const entry of byProvider.values()) {
    const minutes = (win) => win.windowMinutes ?? Number.POSITIVE_INFINITY;
    const windows = [...entry.windows.values()].sort((a, b) => {
      const diff = minutes(a) - minutes(b);
      if (Number.isNaN(diff) || diff === 0) return a.id.localeCompare(b.id);
      return diff;
    });
    if (windows.length === 0) continue;
    providers.push({ provider: entry.provider, name: entry.name, plan: entry.plan, windows });
  }
  return { providers };
}
function withOmpWindowCosts(ledger, providerId, windows, nowMs) {
  const providerName = ompProviderName(providerId);
  if (!providerName || !Array.isArray(windows) || windows.length === 0) return windows;
  return windows.map((win) => {
    if (!win || typeof win.resetsAt !== "number" || !Number.isFinite(win.resetsAt) || typeof win.windowMinutes !== "number" || !Number.isFinite(win.windowMinutes) || win.windowMinutes <= 0) {
      return win;
    }
    const fromMs = win.resetsAt - win.windowMinutes * 6e4;
    if (fromMs >= win.resetsAt || fromMs > nowMs) return win;
    const spend = ledger.getWindowSpend(providerName, fromMs, win.resetsAt);
    if (typeof spend !== "number" || !Number.isFinite(spend)) return win;
    return { ...win, localCostUsd: Math.round(spend * 100) / 100 };
  });
}
async function loadOmpUsageValue({ homeDir, signal, runOmp }) {
  let stdout;
  try {
    stdout = await runOmp(["usage", "--json", "--redact"], { homeDir, signal });
  } catch (err) {
    if (signal?.aborted) throw new UsageFetchError("timeout");
    throw err instanceof UsageFetchError ? err : new UsageFetchError("network");
  }
  let payload;
  try {
    payload = JSON.parse(stdout);
  } catch {
    throw new UsageFetchError("invalid");
  }
  return parseOmpUsageValue(payload);
}
async function fetchOpenDesignControlPlane(controlKey, workspaceIdHint, requestJson) {
  const base = "https://amr-api.open-design.ai";
  const headers = bearerHeaders(controlKey);
  let wsId = workspaceIdHint;
  if (!wsId) {
    const ws = await requestJson(`${base}/api/v1/workspaces/current`, { headers });
    wsId = isRecord(ws) && (ws.activeWorkspaceId || ws.workspaceId) ? String(ws.activeWorkspaceId || ws.workspaceId) : null;
  }
  if (!wsId) return null;
  const pre = await requestJson(
    `${base}/api/v1/workspaces/${encodeURIComponent(wsId)}/billing/preflight`,
    { headers: { ...headers, "x-vela-workspace-id": wsId } }
  );
  if (!isRecord(pre)) return null;
  const cp = isRecord(pre.codingPlan) ? pre.codingPlan : pre;
  const rawWins = Array.isArray(cp.windows) ? cp.windows : [];
  const windows = [];
  for (const w of rawWins) {
    if (!isRecord(w)) continue;
    const dur = Number(w.durationSeconds || 0);
    const used = Number(w.usedCredits ?? w.used ?? 0);
    const limit = Number(w.limitCredits ?? w.limit ?? 0);
    if (limit <= 0) continue;
    const id = dur === 18e3 ? "5h" : dur === 604800 ? "7d" : `w-${dur}`;
    const label = dur === 18e3 ? "5h window" : dur === 604800 ? "7d window" : "Usage window";
    windows.push({
      id,
      label,
      usedPercent: clampPct(used / limit * 100),
      resetsAt: parseIsoMs(w.resetsAt),
      windowMinutes: dur > 0 ? dur / 60 : null
    });
  }
  if (windows.length === 0) return null;
  return {
    windows,
    balanceUsd: typeof pre.balanceUsd === "number" ? Math.round(pre.balanceUsd * 100) / 100 : null
  };
}
async function loadOpenDesignValue({ controlKey, workspaceId, requestJson }) {
  if (controlKey) {
    const live = await fetchOpenDesignControlPlane(controlKey, workspaceId, requestJson);
    if (!live) throw new UsageFetchError("invalid");
    return {
      plan: null,
      note: null,
      windows: live.windows,
      creditsRemainingUsd: live.balanceUsd,
      creditsLimitUsd: null
    };
  }
  return {
    plan: null,
    note: "API key configured",
    windows: [],
    creditsRemainingUsd: null,
    creditsLimitUsd: null
  };
}
function isMemoryOnlyProviderItem(item) {
  return item?.memoryOnly === true;
}
function normalizeOrcaItem(raw, nowMs) {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || typeof raw.name !== "string") return null;
  if (!Array.isArray(raw.windows) || raw.windows.length === 0) return null;
  const windows = [];
  for (const w of raw.windows) {
    if (!isRecord(w) || typeof w.usedPercent !== "number") continue;
    const id = typeof w.id === "string" ? w.id : "";
    if (!id) continue;
    windows.push({
      id,
      label: typeof w.label === "string" ? w.label : id,
      usedPercent: clampPct(w.usedPercent),
      resetsAt: typeof w.resetsAt === "number" ? w.resetsAt : null,
      windowMinutes: typeof w.windowMinutes === "number" && Number.isFinite(w.windowMinutes) && w.windowMinutes > 0 ? w.windowMinutes : null
    });
  }
  if (windows.length === 0) return null;
  const updatedAt = typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt) ? raw.updatedAt : nowMs;
  return {
    id: raw.id,
    name: raw.name,
    source: "orca",
    hostName: typeof raw.hostName === "string" ? raw.hostName : void 0,
    ...raw.memoryOnly === true ? { memoryOnly: true } : {},
    configured: true,
    error: null,
    plan: typeof raw.plan === "string" ? raw.plan : null,
    windows,
    creditsRemainingUsd: typeof raw.creditsRemainingUsd === "number" ? raw.creditsRemainingUsd : null,
    creditsLimitUsd: typeof raw.creditsLimitUsd === "number" ? raw.creditsLimitUsd : null,
    updatedAt
  };
}
function readOrcaItems(value) {
  if (!isRecord(value) || !Array.isArray(value.items)) return [];
  return value.items.filter((item) => isRecord(item) && typeof item.id === "string");
}
function mergeOrcaItems(freshItems, previousItems) {
  if (freshItems.length === 0) {
    return previousItems.map((item) => ({ ...item, preserved: true }));
  }
  const merged = freshItems.map((item) => ({ ...item, preserved: false }));
  const seen = new Set(freshItems.map((item) => item.id));
  for (const old of previousItems) {
    if (seen.has(old.id)) continue;
    merged.push({ ...old, preserved: true });
  }
  return merged;
}
function createUsageCollector({
  rpcClient,
  homeDir = homedir6(),
  stateDir = join6(homedir6(), ".local", "state", "orca-bot-chat"),
  platform = process.platform,
  xdgConfigHome = process.env.XDG_CONFIG_HOME,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  hostName = hostname2(),
  timeZone = null,
  runOmpCommand: runOmpCommand2 = runOmpCommand,
  loadOmpModels,
  log = (line) => console.log(line),
  timeoutMs = 4e3,
  ttlMs = 6e4,
  graceMs = GRACE_MS
} = {}) {
  const ledger = createUsageLedger({ homeDir, stateDir, now, timeZone, loadOmpModels });
  ledger.warmUp();
  const services = /* @__PURE__ */ new Map();
  const usageConfigPath = join6(
    xdgConfigHome || join6(homeDir, ".config"),
    "orca-bot-chat",
    "usage.json"
  );
  function serviceFor(def) {
    let service = services.get(def.id);
    if (!service) {
      service = createUsageService({
        id: def.id,
        name: def.name,
        stateDir,
        persist: def.persist !== false,
        toStored: def.toStored ?? null,
        now,
        fetchImpl,
        timeoutMs,
        ttlMs,
        log
      });
      services.set(def.id, service);
    }
    return service;
  }
  return async function collectUsage({ fresh = false } = {}) {
    const nowMs = now();
    const freshDeadline = fresh ? Date.now() + FRESH_WAIT_MS : 0;
    const openKodoCfgPath = platform === "darwin" ? join6(homeDir, "Library", "Application Support", "openkodo", "config.json") : join6(xdgConfigHome || join6(homeDir, ".config"), "openkodo", "config.json");
    const orcaDef = typeof rpcClient?.fetchOrcaUsage === "function" ? {
      id: "orca",
      name: "Orca",
      persist: true,
      toStored: (value) => {
        const items = readOrcaItems(value).filter((item) => !isMemoryOnlyProviderItem(item));
        return items.length > 0 ? { items } : null;
      }
    } : null;
    const orcaService = orcaDef ? serviceFor(orcaDef) : null;
    const orcaLoad = async ({ now: readNow, previous }) => {
      const fetched = await rpcClient.fetchOrcaUsage(readNow());
      if (!Array.isArray(fetched)) throw new UsageFetchError("invalid");
      const freshItems = [];
      for (const raw of fetched) {
        const normalized = normalizeOrcaItem(raw, readNow());
        if (normalized) freshItems.push(normalized);
      }
      return { items: mergeOrcaItems(freshItems, readOrcaItems(previous)) };
    };
    const [
      cmdJson,
      okJson,
      piAuth,
      dshEnv,
      amrConfig,
      codexLimits,
      usageConfig,
      initialOrcaState
    ] = await Promise.all([
      readJsonOrNull(join6(homeDir, ".commandcode", "auth.json")),
      readJsonOrNull(openKodoCfgPath),
      readJsonOrNull(join6(homeDir, ".pi", "agent", "auth.json")),
      readDotEnvOrEmpty(join6(homeDir, ".dsh", ".env")),
      readJsonOrNull(join6(homeDir, ".amr", "config.json")),
      readLatestCodexRateLimits(join6(homeDir, ".codex"), nowMs),
      readJsonOrNull(usageConfigPath),
      orcaService ? orcaService.read({ load: orcaLoad, force: fresh, waitMs: 0 }) : Promise.resolve(null)
    ]);
    const planOverrides = isRecord(usageConfig) && isRecord(usageConfig.plans) ? usageConfig.plans : null;
    const cmdKey = isRecord(cmdJson) && typeof cmdJson.apiKey === "string" && cmdJson.apiKey.trim() || extractPiKey(piAuth, "command-code") || dshEnv.COMMAND_CODE_API_KEY || null;
    const okKey = isRecord(okJson) && typeof okJson.api_key === "string" && okJson.api_key.trim() || extractPiKey(piAuth, "openkodo");
    const ocKey = extractPiKey(piAuth, "opencode-go") || dshEnv.OPENCODE_GO_API_KEY || null;
    const odKey = extractPiKey(piAuth, "opendesign");
    const odControlKey = isRecord(amrConfig) && typeof amrConfig.controlKey === "string" && amrConfig.controlKey.trim() || process.env.OPENDESIGN_CONTROL_KEY || null;
    const ollamaKey = extractPiKey(piAuth, "ollama");
    const initialOrcaItems = readOrcaItems(initialOrcaState?.value);
    const hasOrcaOpenCodeGo = initialOrcaItems.some(
      (p) => String(p.name || "").toLowerCase() === "opencode go"
    );
    const externalDefs = [];
    if (okKey) {
      externalDefs.push({
        key: "ok",
        id: `openkodo-${hostName}`,
        name: "OpenKodo",
        source: "external",
        hostName,
        persist: true,
        base: { plan: null, windows: [], creditsRemainingUsd: null, creditsLimitUsd: null },
        load: ({ requestJson, now: readNow }) => loadOpenKodoValue({ apiKey: okKey, requestJson, now: readNow })
      });
    }
    if (cmdKey) {
      externalDefs.push({
        key: "cmd",
        id: `command-code-${hostName}`,
        name: "Command Code",
        source: "external",
        hostName,
        persist: true,
        base: { plan: null, windows: [], creditsRemainingUsd: null, creditsLimitUsd: null },
        load: ({ requestJson }) => loadCommandCodeValue({ apiKey: cmdKey, requestJson })
      });
    }
    if (ocKey && !hasOrcaOpenCodeGo) {
      externalDefs.push({
        key: "oc",
        id: `opencode-go-${hostName}`,
        name: "OpenCode Go",
        source: "external",
        hostName,
        persist: true,
        base: { plan: null, windows: [], creditsRemainingUsd: null, creditsLimitUsd: null },
        load: ({ requestJson }) => loadOpenCodeGoValue({ apiKey: ocKey, requestJson })
      });
    }
    if (existsSync3(join6(homeDir, ".omp", "agent", "agent.db"))) {
      externalDefs.push({
        key: "omp",
        id: `omp-usage-${hostName}`,
        name: "omp",
        source: "external",
        hostName,
        persist: true,
        load: ({ signal }) => loadOmpUsageValue({ homeDir, signal, runOmp: runOmpCommand2 })
      });
    }
    if (ollamaKey) {
      externalDefs.push({
        key: "ollama",
        id: `ollama-${hostName}`,
        name: "Ollama Cloud",
        source: "external",
        hostName,
        persist: true,
        base: { plan: null, windows: [], creditsRemainingUsd: null, creditsLimitUsd: null },
        load: ({ requestJson }) => loadOllamaValue({
          apiKey: ollamaKey,
          cooldownUntilMs: null,
          requestJson,
          timeZone
        })
      });
    }
    const externalEntries = externalDefs.map((def) => ({ def, service: serviceFor(def), state: null }));
    const initialExternalStates = await Promise.all(
      externalEntries.map(
        ({ def, service }) => service.read({ load: def.load, force: fresh, waitMs: 0 })
      )
    );
    for (let i = 0; i < externalEntries.length; i += 1) {
      externalEntries[i].state = initialExternalStates[i];
    }
    const ollamaEntry = externalEntries.find((entry) => entry.def.key === "ollama");
    const ollamaValue = isRecord(ollamaEntry?.state.value) ? ollamaEntry.state.value : null;
    const externalDailyByProvider = {};
    if (ollamaValue && isRecord(ollamaValue.dailyBuckets) && Object.keys(ollamaValue.dailyBuckets).length > 0) {
      externalDailyByProvider["Ollama Cloud"] = ollamaValue.dailyBuckets;
    }
    const ledgerSnap = await ledger.getSnapshot({
      nowMs,
      fresh,
      externalDailyByProvider
    });
    let odEntry = null;
    if (odKey) {
      const odDef = {
        key: "od",
        id: `opendesign-${hostName}`,
        name: "OpenDesign",
        source: "external",
        hostName,
        persist: true,
        base: {
          plan: null,
          windows: [],
          creditsRemainingUsd: null,
          creditsLimitUsd: null
        },
        load: ({ requestJson }) => loadOpenDesignValue({
          controlKey: odControlKey,
          workspaceId: isRecord(amrConfig) ? amrConfig.workspaceId : null,
          requestJson
        })
      };
      const service = serviceFor(odDef);
      odEntry = { def: odDef, service, state: null };
      odEntry.state = await service.read({ load: odDef.load, force: fresh, waitMs: 0 });
    }
    const waitDeadline = fresh ? freshDeadline : Date.now() + graceMs;
    const waitRemainingMs = () => Math.max(0, waitDeadline - Date.now());
    const [finalOrcaState, ...finalExternalStates] = await Promise.all([
      orcaService ? orcaService.read({ waitMs: waitRemainingMs() }) : Promise.resolve(null),
      ...externalEntries.map((entry) => entry.service.read({ waitMs: waitRemainingMs() })),
      ...odEntry ? [odEntry.service.read({ waitMs: waitRemainingMs() })] : []
    ]);
    for (let i = 0; i < externalEntries.length; i += 1) {
      externalEntries[i].state = finalExternalStates[i];
    }
    if (odEntry) {
      odEntry.state = finalExternalStates[externalEntries.length];
    }
    const finalOllamaEntry = externalEntries.find((entry) => entry.def.key === "ollama");
    const finalOllamaValue = isRecord(finalOllamaEntry?.state?.value) ? finalOllamaEntry.state.value : null;
    const finalDailyByProvider = {};
    if (finalOllamaValue && isRecord(finalOllamaValue.dailyBuckets) && Object.keys(finalOllamaValue.dailyBuckets).length > 0) {
      finalDailyByProvider["Ollama Cloud"] = finalOllamaValue.dailyBuckets;
    }
    const effectiveLedgerSnap = Object.keys(finalDailyByProvider).length > 0 ? await ledger.getSnapshot({ nowMs, externalDailyByProvider: finalDailyByProvider }) : ledgerSnap;
    const days = effectiveLedgerSnap.dailyUsage.days;
    const todayMap = days[days.length - 1]?.byProvider ?? {};
    const yesterdayMap = days[days.length - 2]?.byProvider ?? {};
    const addDaily = (prov) => ({
      ...prov,
      todayUsd: todayMap[prov.name] ?? 0,
      yesterdayUsd: yesterdayMap[prov.name] ?? 0,
      recentDaily: days.slice(-7).map((d) => ({
        date: d.date,
        usd: d.byProvider[prov.name] ?? 0
      }))
    });
    const orcaItems = readOrcaItems(finalOrcaState?.value);
    const enrichedOrca = orcaItems.map((item) => {
      const updatedAt = typeof item.updatedAt === "number" && Number.isFinite(item.updatedAt) ? item.updatedAt : finalOrcaState?.updatedAt ?? null;
      const error = finalOrcaState?.error === "login" ? "login" : null;
      let windows = Array.isArray(item.windows) ? item.windows : [];
      if (item.name === "Codex") {
        const codexPrimary = codexLimits?.primary ?? null;
        const codexWeekly = [codexLimits?.primary, codexLimits?.secondary].find(
          (w) => w?.windowMinutes === 10080
        ) ?? null;
        windows = windows.map((w) => {
          const minutes = w.id === "5h" ? codexPrimary?.windowMinutes ?? null : w.id === "weekly" ? codexWeekly?.windowMinutes ?? null : null;
          const label = minutes !== null ? WINDOW_LABELS_BY_MINUTES.get(minutes) : void 0;
          return {
            ...w,
            windowMinutes: minutes,
            ...label ? { label } : {}
          };
        });
        if (codexWeekly && !windows.some((w) => w.id === "weekly")) {
          windows = [
            ...windows,
            {
              id: "weekly",
              label: "Weekly",
              usedPercent: codexWeekly.usedPercent,
              resetsAt: codexWeekly.resetsAt,
              windowMinutes: 10080
            }
          ];
        }
      }
      const memoryOnly = isMemoryOnlyProviderItem(item);
      return {
        id: item.id,
        name: item.name,
        source: "orca",
        hostName: item.hostName,
        configured: true,
        error,
        plan: item.plan ?? null,
        windows,
        creditsRemainingUsd: item.creditsRemainingUsd ?? null,
        creditsLimitUsd: item.creditsLimitUsd ?? null,
        updatedAt,
        pending: Boolean(finalOrcaState?.fetching),
        ...memoryOnly ? { memoryOnly: true } : {}
      };
    });
    function buildExternalProvider(entry, state) {
      const { def } = entry;
      const value = isRecord(state?.value) ? state.value : {};
      const base = def.base ?? {};
      const override = resolvePlanOverride(planOverrides, def);
      const ownPlan = Object.prototype.hasOwnProperty.call(value, "plan") ? value.plan : base.plan ?? null;
      const plan = ownPlan ?? (isRecord(override) && typeof override.plan === "string" ? override.plan : null);
      const ownLimit = typeof value.creditsLimitUsd === "number" ? value.creditsLimitUsd : typeof base.creditsLimitUsd === "number" ? base.creditsLimitUsd : null;
      const creditsLimitUsd = ownLimit ?? (isRecord(override) && typeof override.creditsLimitUsd === "number" ? override.creditsLimitUsd : null);
      return {
        id: def.id,
        name: def.name,
        source: def.source,
        hostName: def.hostName,
        configured: true,
        error: state?.error ?? null,
        plan,
        note: typeof value.note === "string" ? value.note : null,
        windows: Array.isArray(value.windows) ? value.windows : [],
        creditsRemainingUsd: typeof value.creditsRemainingUsd === "number" ? value.creditsRemainingUsd : typeof base.creditsRemainingUsd === "number" ? base.creditsRemainingUsd : null,
        creditsLimitUsd,
        updatedAt: state?.updatedAt ?? null,
        pending: Boolean(state?.fetching),
        ...def.memoryOnly ? { memoryOnly: true } : {}
      };
    }
    const orcaHasOpenCodeGo = enrichedOrca.some(
      (prov) => String(prov.name || "").toLowerCase() === "opencode go"
    );
    const externalByKey = new Map(externalEntries.map((entry) => [entry.def.key, entry]));
    const externalList = [
      externalByKey.get("ok"),
      odEntry,
      externalByKey.get("ollama"),
      externalByKey.get("cmd"),
      orcaHasOpenCodeGo ? null : externalByKey.get("oc")
    ].filter(Boolean).map((entry) => buildExternalProvider(entry, entry.state));
    const ompEntry = externalByKey.get("omp");
    const ompValue = isRecord(ompEntry?.state?.value) ? ompEntry.state.value : null;
    const takenNames = new Set(
      [...enrichedOrca, ...externalList].map((prov) => String(prov.name || "").toLowerCase())
    );
    for (const item of Array.isArray(ompValue?.providers) ? ompValue.providers : []) {
      if (!isRecord(item) || typeof item.provider !== "string" || typeof item.name !== "string" || !item.name) {
        continue;
      }
      const nameKey = item.name.toLowerCase();
      if (takenNames.has(nameKey)) continue;
      takenNames.add(nameKey);
      externalList.push({
        id: `omp-${item.provider}-${hostName}`,
        name: item.name,
        source: "external",
        hostName,
        configured: true,
        error: ompEntry?.state?.error ?? null,
        plan: typeof item.plan === "string" ? item.plan : null,
        note: null,
        windows: withOmpWindowCosts(
          ledger,
          item.provider,
          Array.isArray(item.windows) ? item.windows : [],
          nowMs
        ),
        creditsRemainingUsd: null,
        creditsLimitUsd: null,
        updatedAt: ompEntry?.state?.updatedAt ?? null,
        pending: Boolean(ompEntry?.state?.fetching)
      });
    }
    const providers = [...enrichedOrca, ...externalList].map(addDaily);
    const pending = Boolean(
      finalOrcaState?.fetching || externalEntries.some((entry) => entry.state?.fetching) || odEntry?.state?.fetching
    );
    return {
      updatedAt: nowMs,
      indexing: effectiveLedgerSnap.indexing,
      pending,
      dailyUsage: effectiveLedgerSnap.dailyUsage,
      providers
    };
  };
}

// server/index.mjs
var brotliCompressAsync = promisify(brotliCompress);
var gzipAsync = promisify(gzip);
var COMPRESSIBLE_EXTENSIONS = /* @__PURE__ */ new Set([".html", ".js", ".css", ".json", ".svg", ".webmanifest"]);
var BROTLI_QUALITY = 5;
function chooseContentEncoding(header) {
  if (!header) return null;
  const weights = /* @__PURE__ */ new Map();
  for (const part of String(header).split(",")) {
    const [rawName, ...params] = part.trim().split(";");
    const name = rawName.trim().toLowerCase();
    if (!name) continue;
    let q = 1;
    for (const param of params) {
      const [key, value] = param.trim().split("=");
      if (key?.trim().toLowerCase() === "q") {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) q = parsed;
      }
    }
    weights.set(name, Math.max(weights.get(name) ?? 0, q));
  }
  const wildcard = weights.get("*") ?? 0;
  const brQ = weights.has("br") ? weights.get("br") : wildcard;
  const gzipQ = weights.has("gzip") ? weights.get("gzip") : wildcard;
  if (brQ <= 0 && gzipQ <= 0) return null;
  return brQ >= gzipQ ? "br" : "gzip";
}
var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml"
};
var CSP = "default-src 'self'; img-src 'self' data: blob:; connect-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'self' blob: data:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'";
var VISUAL_FRAME_CSP = "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'unsafe-inline'; img-src data: blob:; font-src data:";
function buildSandboxedVisualDocument(rawHtml, { colorMode = "light", frameId = "" } = {}) {
  const vars = colorMode === "dark" ? ":root{color-scheme:dark;--background:#191918;--foreground:#f2f2ef;--card:#222220;--card-foreground:#f2f2ef;--muted:#252523;--muted-foreground:#9a9a92;--accent:#5b97ff;--accent-foreground:#0e1726;--border:rgba(255,255,255,0.12);--radius:10px;--font-sans:system-ui,-apple-system,sans-serif;--font-mono:ui-monospace,monospace;--chart-1:#5b97ff;--chart-2:#38bdf8;--chart-3:#34d399;--chart-4:#fbbf24;--chart-5:#f87171;}" : ":root{color-scheme:light;--background:#ffffff;--foreground:#151514;--card:#f6f6f5;--card-foreground:#151514;--muted:#efefed;--muted-foreground:#73736d;--accent:#1d5bbf;--accent-foreground:#ffffff;--border:rgba(20,20,19,0.12);--radius:10px;--font-sans:system-ui,-apple-system,sans-serif;--font-mono:ui-monospace,monospace;--chart-1:#1d5bbf;--chart-2:#0284c7;--chart-3:#059669;--chart-4:#d97706;--chart-5:#dc2626;}";
  const safeId = JSON.stringify(String(frameId || ""));
  const headInjection = `<meta name="viewport" content="width=device-width, initial-scale=1" /><style>${vars}*,*::before,*::after{box-sizing:border-box;}html{height:auto;}body{margin:0;width:100%;height:auto;background:var(--background);color:var(--foreground);font-family:var(--font-sans);font-size:13px;line-height:1.5;overflow-x:auto;overflow-y:hidden;}</style><script>(function(){var id=${safeId},last=0,sent=false,prevHeight=0,prevInner=window.innerHeight||0,locked=false,viewportHeight=0;try{var vp=new URLSearchParams(location.search).get('vp');if(vp){viewportHeight=Math.max(0,Math.round(Number(vp))||0);}}catch(e){}function send(h){if(!id)return;if(!sent||Math.abs(h-last)>1){sent=true;last=h;parent.postMessage({__orcaVisualId:id,height:h},'*');}}function post(){if(locked)return;var b=document.body;if(!b)return;var h=Math.ceil(b.getBoundingClientRect().height);var inner=window.innerHeight||0;var dh=h-prevHeight,dinner=inner-prevInner;prevHeight=h;prevInner=inner;if(h<0)return;if((dh>0&&dinner>0)||(dh<0&&dinner<0)){locked=true;var target=viewportHeight>0?viewportHeight:inner;if(viewportHeight>0&&inner>viewportHeight+(h-inner)+1)target=inner;send(target);return;}send(h);}window.addEventListener('load',post);window.addEventListener('resize',post);if(typeof ResizeObserver==='function'&&document.body){new ResizeObserver(post).observe(document.body);}else{window.addEventListener('DOMContentLoaded',function(){if(typeof ResizeObserver==='function'&&document.body)new ResizeObserver(post).observe(document.body);post();});}setTimeout(post,40);setTimeout(post,180);})();</script>`;
  if (/<head[^>]*>/i.test(rawHtml)) {
    return rawHtml.replace(/<head[^>]*>/i, (m) => `${m}${headInjection}`);
  }
  return `<!doctype html><html><head><meta charset="utf-8" />${headInjection}</head><body>${rawHtml}</body></html>`;
}
var MAX_SUBSCRIPTIONS = 32;
var MAX_NOTIFIED_KEYS = 500;
var MAX_CHAT_ATTACHMENTS = 8;
var MAX_CHAT_SEND_JSON_BYTES = 32 * 1024 * 1024;
var MAX_CHAT_ATTACHMENT_TOKENS = 512;
var DEFAULT_PUSH_SUBJECT = "mailto:noreply@example.com";
function readSqliteUserVersion(dbPath) {
  const fd = openSync(dbPath, "r");
  try {
    const buf = Buffer.alloc(68);
    const bytes = readSync(fd, buf, 0, 68, 0);
    if (bytes < 64 || buf.subarray(0, 15).toString("ascii") !== "SQLite format 3") {
      throw new Error("Cannot read the bot-items.sqlite header");
    }
    return buf.readUInt32BE(60);
  } finally {
    closeSync(fd);
  }
}
function requestLocale(url) {
  return resolveLocale({ lang: url?.searchParams?.get("lang") });
}
function ownerLoginFromTailscale(env = process.env) {
  if (env.ORCA_BOT_CHAT_OWNER) return env.ORCA_BOT_CHAT_OWNER;
  try {
    const raw = execFileSync("tailscale", ["status", "--json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    });
    const status = JSON.parse(raw);
    const login = status?.User?.[String(status?.Self?.UserID)]?.LoginName;
    return typeof login === "string" && login.trim() ? login.trim() : null;
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}
var WRITE_FAILURE_REASONS = /* @__PURE__ */ new Set(["unreachable", "timeout", "rejected", "other"]);
var UNREACHABLE_ERROR_CODES = /* @__PURE__ */ new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
  "ECONNABORTED"
]);
function classifyWriteFailureReason(err) {
  if (err && typeof err === "object" && WRITE_FAILURE_REASONS.has(err.reason)) return err.reason;
  const code = err && typeof err === "object" && typeof err.code === "string" ? err.code : "";
  if (code === "ETIMEDOUT" || code === "ESOCKETTIMEDOUT") return "timeout";
  if (UNREACHABLE_ERROR_CODES.has(code)) return "unreachable";
  const message = err instanceof Error ? err.message : String(err ?? "");
  if (/timed? ?out|timeout/i.test(message)) return "timeout";
  if (/ECONNREFUSED|connection refused|ECONNRESET|ENOTFOUND|EHOSTUNREACH|ENETUNREACH|EPIPE|not connected|offline|socket hang up|websocket.*(?:error|closed)/i.test(
    message
  )) {
    return "unreachable";
  }
  if (/reject|refus/i.test(message)) return "rejected";
  return "other";
}
function writeHostKind(rpcClient, hostId, orcaBotId) {
  if (typeof rpcClient?.hostKind === "function") {
    try {
      const kind = rpcClient.hostKind(hostId, orcaBotId);
      if (kind === "local" || kind === "remote") return kind;
    } catch {
    }
  }
  return hostId && hostId !== "local" ? "remote" : "local";
}
function logFailedWrite(log, kind, rpcClient, hostId, orcaBotId, err) {
  try {
    log(
      JSON.stringify({
        kind,
        host: writeHostKind(rpcClient, hostId, orcaBotId),
        reason: classifyWriteFailureReason(err)
      })
    );
  } catch {
  }
}
function sendJson(res, status, data) {
  const payload = res.locale === "ja" && data && typeof data === "object" && data.ok === false && typeof data.error === "string" ? { ...data, error: localizeServerError("ja", data.error) } : data;
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Length", String(body.length));
  res.end(body);
}
function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        rejectBody(new Error("Request is too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        rejectBody(new Error("The request body is not valid JSON"));
      }
    });
    req.on("error", rejectBody);
  });
}
function writeSecretFile(target, value) {
  mkdirSync(dirname3(target), { recursive: true, mode: 448 });
  const tmp = `${target}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 384 });
  chmodSync(tmp, 384);
  renameSync(tmp, target);
}
function writeSecretJson(dir, filename, value) {
  writeSecretFile(join7(dir, filename), value);
}
function readSecretJson(dir, filename) {
  const target = join7(dir, filename);
  if (!existsSync4(target)) return null;
  try {
    return JSON.parse(readFileSync3(target, "utf8"));
  } catch {
    return null;
  }
}
function buildItemQuestionKey(item) {
  const hostPart = item.hostId || "local";
  const rawToken = item.questionId || "";
  const qPart = rawToken ? String(rawToken) : createHash4("sha256").update(String(item.question || ""), "utf8").digest("hex").slice(0, 16);
  return `${hostPart}::${item.uid}::${qPart}`;
}
function buildPreviousQuestionKey(item) {
  const hostPart = item.hostId || "local";
  const rawToken = item.questionId || item.othersEventNum || "";
  const qPart = rawToken ? String(rawToken) : createHash4("sha256").update(String(item.question || ""), "utf8").digest("hex").slice(0, 16);
  return `${hostPart}::${item.uid}::${qPart}`;
}
function connectedHosts(bots, items) {
  return new Set([...Object.values(bots || {}), ...items].map((entry) => entry.hostId || "local"));
}
function buildLegacyQuestionKey(item) {
  const rawToken = item.questionId || item.othersEventNum || "";
  return `${item.uid}::${rawToken}`;
}
function isItemDeferred(deferredMap, item) {
  const entry = deferredMap[item.uid];
  if (!entry || typeof entry !== "object") return false;
  if (!entry.questionKey) return true;
  return entry.questionKey === buildItemQuestionKey(item) || entry.questionKey === buildPreviousQuestionKey(item) || entry.questionKey === buildLegacyQuestionKey(item);
}
function isBotFailed(failedBots, botId, profile) {
  if (!Array.isArray(failedBots) || failedBots.length === 0) return false;
  const names = [botId, profile?.name, profile?.id].filter(
    (name) => typeof name === "string" && name.length > 0
  );
  const hostNames = [profile?.hostName, profile?.hostId].filter(
    (name) => typeof name === "string" && name.length > 0
  );
  for (const label of failedBots) {
    if (typeof label !== "string") continue;
    for (const name of names) {
      if (label === name) return true;
      if (label.startsWith(`${name} (`) && label.endsWith(")")) {
        const labelHost = label.slice(name.length + 2, -1);
        if (hostNames.length === 0 || hostNames.includes(labelHost)) return true;
      }
    }
  }
  return false;
}
function hostHasFailedBot(hostId, bots, failedBots) {
  if (!Array.isArray(failedBots) || failedBots.length === 0) return false;
  for (const [botKey, profile] of Object.entries(bots || {})) {
    if ((profile?.hostId || "local") !== hostId) continue;
    if (isBotFailed(failedBots, botKey, profile)) return true;
  }
  return false;
}
function isActiveRecordResponseSuccessful(record, bots, failedBots, offlineHosts) {
  const match = Object.entries(bots || {}).find(
    ([botKey2, profile2]) => botKey2 === record.botId || record.botName && profile2?.name === record.botName || profile2?.id === record.botId
  );
  if (!match) return false;
  const [botKey, profile] = match;
  if (record.hostId && (profile?.hostId || "local") !== record.hostId) return false;
  const hostNames = [profile?.hostId, profile?.hostName].filter(
    (name) => typeof name === "string" && name.length > 0
  );
  if (Array.isArray(offlineHosts) && offlineHosts.some((name) => hostNames.includes(name))) {
    return false;
  }
  return !isBotFailed(failedBots, botKey, profile);
}
function limitNotifiedKeys(keys, protectedKeys) {
  const unique = Array.from(new Set(keys.filter((key) => typeof key === "string" && key)));
  if (unique.length <= MAX_NOTIFIED_KEYS) return unique;
  const protectedSet = new Set(protectedKeys);
  const keptProtected = unique.filter((key) => protectedSet.has(key));
  const unprotected = unique.filter((key) => !protectedSet.has(key));
  const room = Math.max(0, MAX_NOTIFIED_KEYS - keptProtected.length);
  const keptSet = /* @__PURE__ */ new Set([...keptProtected, ...unprotected.slice(-room)]);
  return unique.filter((key) => keptSet.has(key));
}
function readStoredVapidKey(stateDir, vapidKeyFile) {
  if (vapidKeyFile) {
    if (!existsSync4(vapidKeyFile)) return null;
    try {
      return JSON.parse(readFileSync3(vapidKeyFile, "utf8"));
    } catch {
      return null;
    }
  }
  return readSecretJson(stateDir, "push-vapid.json");
}
function createPushCoordinator({
  stateDir,
  rpcClient,
  pushSender,
  pushSubject = DEFAULT_PUSH_SUBJECT,
  loadDeferredMap,
  vapidKeyFile
}) {
  let vapid = null;
  let scanning = false;
  let generation = 0;
  const protectedKeys = /* @__PURE__ */ new Set();
  function ensureVapid() {
    if (vapid) return vapid;
    const saved = readStoredVapidKey(stateDir, vapidKeyFile);
    if (saved?.privateKey) {
      try {
        vapid = loadVapidKeyPair(saved.privateKey);
        return vapid;
      } catch {
      }
    }
    vapid = generateVapidKeyPair();
    const next = { privateKey: vapid.pem };
    if (vapidKeyFile) writeSecretFile(vapidKeyFile, next);
    else writeSecretJson(stateDir, "push-vapid.json", next);
    return vapid;
  }
  function loadSubscriptions() {
    const data = readSecretJson(stateDir, "push-subscriptions.json");
    return Array.isArray(data?.subscriptions) ? data.subscriptions : [];
  }
  function saveSubscriptions(list) {
    writeSecretJson(stateDir, "push-subscriptions.json", {
      subscriptions: list.slice(-MAX_SUBSCRIPTIONS)
    });
  }
  function loadNotified() {
    const data = readSecretJson(stateDir, "push-notified.json");
    const empty = { seededHosts: [], keys: [], activeMap: /* @__PURE__ */ new Map(), handledUids: /* @__PURE__ */ new Set() };
    if (!data || !Array.isArray(data.keys)) return empty;
    let seededHosts = [];
    if (Array.isArray(data.seededHosts)) seededHosts = data.seededHosts;
    else if (data.seeded === true) seededHosts = ["local"];
    const activeMap = /* @__PURE__ */ new Map();
    if (Array.isArray(data.activeUids)) {
      for (const entry of data.activeUids) {
        if (typeof entry === "string" && entry) {
          activeMap.set(entry, { uid: entry });
          continue;
        }
        if (!entry || typeof entry !== "object" || typeof entry.uid !== "string" || !entry.uid) {
          continue;
        }
        activeMap.set(entry.uid, {
          uid: entry.uid,
          ...typeof entry.hostId === "string" ? { hostId: entry.hostId } : {},
          ...typeof entry.hostName === "string" ? { hostName: entry.hostName } : {},
          ...typeof entry.botId === "string" ? { botId: entry.botId } : {},
          ...typeof entry.botName === "string" ? { botName: entry.botName } : {},
          ...typeof entry.key === "string" ? { key: entry.key } : {}
        });
      }
    }
    const handledUids = new Set(
      Array.isArray(data.handledUids) ? data.handledUids.filter((uid) => typeof uid === "string" && uid) : []
    );
    return {
      seededHosts,
      keys: data.keys.filter((key) => typeof key === "string" && key),
      activeMap,
      handledUids
    };
  }
  function saveNotified(notified) {
    const keysToProtect = /* @__PURE__ */ new Set([
      ...protectedKeys,
      ...Array.from(notified.activeMap.values()).map((record) => record.key).filter((key) => typeof key === "string" && key)
    ]);
    writeSecretJson(stateDir, "push-notified.json", {
      seeded: true,
      seededHosts: Array.from(new Set(notified.seededHosts)),
      keys: limitNotifiedKeys(notified.keys, keysToProtect),
      activeUids: Array.from(notified.activeMap.values()),
      handledUids: Array.from(notified.handledUids)
    });
  }
  async function deliverToSub(sub, payloadObj, { topic, ttl } = {}) {
    const payloadBytes = Buffer.from(JSON.stringify(payloadObj), "utf8");
    if (typeof pushSender === "function") {
      return pushSender(sub, payloadBytes, {
        ...topic ? { topic } : {},
        ...ttl ? { ttl } : {}
      });
    }
    const keyPair = ensureVapid();
    return sendWebPush(sub, payloadBytes, {
      privateKey: keyPair.privateKey,
      publicKeyB64: keyPair.publicKeyB64,
      subject: pushSubject,
      ...topic ? { topic } : {},
      ...ttl ? { ttl } : {}
    });
  }
  async function sendDismissToSubs(subs, uid, activeTags, goneEndpoints) {
    if (subs.length === 0) return;
    const payload = { type: "dismiss", tag: `orca-bot-chat-${uid}`, activeTags };
    const options = { topic: pushTopicForUid(uid), ttl: "300" };
    for (const sub of subs) {
      if (goneEndpoints.has(sub.endpoint)) continue;
      const res = await deliverToSub(sub, payload, options);
      if (res === "gone") goneEndpoints.add(sub.endpoint);
    }
  }
  async function seedExistingItemsIfNeeded() {
    const current = loadNotified();
    if (current.seededHosts.length > 0) return;
    try {
      const { bots, items } = await rpcClient.fetchAllInbox();
      const pending = (items || []).filter((it) => it.status === "needs_you");
      for (const item of pending) {
        protectedKeys.add(buildItemQuestionKey(item));
      }
      const seen = new Set(current.keys);
      const keys = [...current.keys];
      for (const item of pending) {
        const key = buildItemQuestionKey(item);
        if (seen.has(key)) continue;
        seen.add(key);
        keys.push(key);
      }
      saveNotified({
        seededHosts: ["local", ...connectedHosts(bots, pending)],
        keys,
        activeMap: current.activeMap,
        handledUids: current.handledUids
      });
    } catch {
    }
  }
  async function subscribe(rawData, locale = "en") {
    const sub = validateSubscription(rawData);
    await seedExistingItemsIfNeeded();
    const list = loadSubscriptions().filter((s) => s.endpoint !== sub.endpoint);
    list.push({ ...sub, lang: normalizeLocale(locale) ?? "en", createdAt: Date.now() });
    saveSubscriptions(list);
  }
  function unsubscribe(rawData) {
    const endpoint = validateEndpoint(rawData?.endpoint);
    const list = loadSubscriptions().filter((s) => s.endpoint !== endpoint);
    saveSubscriptions(list);
  }
  function isSubscribed(rawData, locale) {
    const endpoint = validateEndpoint(rawData?.endpoint);
    const list = loadSubscriptions();
    const index = list.findIndex((s) => s.endpoint === endpoint);
    if (index === -1) return false;
    const nextLang = normalizeLocale(locale);
    if (nextLang && list[index].lang !== nextLang) {
      const updated = list.slice();
      updated[index] = { ...list[index], lang: nextLang };
      saveSubscriptions(updated);
    }
    return true;
  }
  async function sendTest(rawData, locale = "en") {
    const endpoint = validateEndpoint(rawData?.endpoint);
    const list = loadSubscriptions();
    const target = list.find((s) => s.endpoint === endpoint);
    if (!target) {
      return { status: 404, ok: false, error: "Subscription not found. Turn notifications on again." };
    }
    const outcome = await deliverToSub(target, {
      ...testNotificationTexts(locale),
      tag: "orca-bot-chat-test",
      url: "/"
    });
    if (outcome === "gone") {
      saveSubscriptions(list.filter((s) => s.endpoint !== endpoint));
      return { status: 410, ok: false, error: "The notification subscription expired. Turn notifications on again." };
    }
    if (outcome !== "ok") {
      return { status: 502, ok: false, error: "Could not send the test notification" };
    }
    return { status: 200, ok: true };
  }
  async function scanOnce() {
    if (scanning) return;
    scanning = true;
    try {
      const scanGeneration = generation;
      const subs = loadSubscriptions();
      const notified = loadNotified();
      const { bots, items, failedBots = [], offlineHosts = [] } = await rpcClient.fetchAllInbox(
        void 0,
        { fresh: true }
      );
      if (scanGeneration !== generation) return;
      const nowMs = Date.now();
      const deferredMap = loadDeferredMap();
      const allNeedsYou = (items || []).filter((it) => it.status === "needs_you");
      for (const item of allNeedsYou) {
        protectedKeys.add(buildItemQuestionKey(item));
      }
      const pending = allNeedsYou.filter(
        (it) => !(Number(it.snoozedUntil) > nowMs) && !isItemDeferred(deferredMap, it)
      );
      const seededHostSet = new Set(notified.seededHosts);
      const seenSet = new Set(notified.keys);
      const nextKeys = [...notified.keys];
      const activeMap = new Map(notified.activeMap);
      const handledUids = new Set(notified.handledUids);
      const goneEndpoints = /* @__PURE__ */ new Set();
      let stateChanged = false;
      const addKey = (key) => {
        if (!key || seenSet.has(key)) return;
        seenSet.add(key);
        nextKeys.push(key);
        stateChanged = true;
      };
      const saveState = () => {
        saveNotified({
          seededHosts: Array.from(seededHostSet),
          keys: nextKeys,
          activeMap,
          handledUids
        });
        stateChanged = false;
      };
      const presentHosts = connectedHosts(bots, allNeedsYou);
      if (seededHostSet.size === 0) presentHosts.add("local");
      for (const hostId of presentHosts) {
        if (seededHostSet.has(hostId)) continue;
        for (const item of allNeedsYou) {
          if ((item.hostId || "local") === hostId) addKey(buildItemQuestionKey(item));
        }
        if (!hostHasFailedBot(hostId, bots, failedBots)) {
          seededHostSet.add(hostId);
          stateChanged = true;
        }
      }
      for (const item of allNeedsYou) {
        const key = buildItemQuestionKey(item);
        if (seenSet.has(key)) continue;
        if (seenSet.has(buildPreviousQuestionKey(item)) || seenSet.has(buildLegacyQuestionKey(item))) {
          addKey(key);
        }
      }
      if (failedBots.length === 0 && offlineHosts.length === 0) {
        const presentUids = new Set(allNeedsYou.map((item) => item.uid));
        for (const uid of Array.from(handledUids)) {
          if (!presentUids.has(uid)) {
            handledUids.delete(uid);
            stateChanged = true;
          }
        }
      }
      const eligibleByUid = new Map(pending.map((item) => [item.uid, item]));
      const dismissedUids = [];
      for (const [uid, record] of Array.from(activeMap.entries())) {
        if (eligibleByUid.has(uid)) continue;
        if (!isActiveRecordResponseSuccessful(record, bots, failedBots, offlineHosts)) continue;
        activeMap.delete(uid);
        dismissedUids.push(uid);
        stateChanged = true;
      }
      if (stateChanged) saveState();
      if (dismissedUids.length > 0) {
        const activeTags = Array.from(activeMap.keys()).map((uid) => `orca-bot-chat-${uid}`);
        for (const uid of dismissedUids) {
          await sendDismissToSubs(subs, uid, activeTags, goneEndpoints);
        }
      }
      if (goneEndpoints.size > 0) {
        saveSubscriptions(subs.filter((sub) => !goneEndpoints.has(sub.endpoint)));
      }
      if (generation !== scanGeneration) return;
      for (const item of pending) {
        const key = buildItemQuestionKey(item);
        const previousKey = buildPreviousQuestionKey(item);
        const legacyKey = buildLegacyQuestionKey(item);
        if (seenSet.has(key) || seenSet.has(legacyKey) || handledUids.has(item.uid)) continue;
        if (subs.length === 0) {
          addKey(key);
          continue;
        }
        const botProfile = bots?.[item.botId];
        const botName = botProfile?.name || item.botId;
        const rawAvatar = botProfile?.avatarUrl;
        const pushIcon = typeof rawAvatar === "string" ? rawAvatar.replace(/^\.\//, "/") : void 0;
        const hostId = item.hostId || botProfile?.hostId || "local";
        const basePayload = {
          body: item.question,
          tag: `orca-bot-chat-${item.uid}`,
          url: `/?uid=${encodeURIComponent(item.uid)}`,
          hostId,
          botId: item.botId,
          ...pushIcon ? { icon: pushIcon } : {}
        };
        const options = { topic: pushTopicForUid(item.uid) };
        let deliveredAny = false;
        for (const sub of subs) {
          if (goneEndpoints.has(sub.endpoint)) continue;
          const payload = {
            title: replyWaitingTitle(sub.lang === "ja" ? "ja" : "en", botName),
            ...basePayload
          };
          const res = await deliverToSub(sub, payload, options);
          if (res === "ok") deliveredAny = true;
          else if (res === "gone") goneEndpoints.add(sub.endpoint);
        }
        const allGone = subs.every((sub) => goneEndpoints.has(sub.endpoint));
        const activeRecord = {
          uid: item.uid,
          hostId,
          hostName: item.hostName || botProfile?.hostName,
          botId: item.botId,
          botName,
          key
        };
        if (generation !== scanGeneration) {
          if (deliveredAny || allGone) {
            const latest = loadNotified();
            const latestHandled = latest.handledUids.has(item.uid) || latest.keys.includes(key) || latest.keys.includes(previousKey) || latest.keys.includes(legacyKey) || isItemDeferred(loadDeferredMap(), item);
            if (deliveredAny && latestHandled) {
              latest.activeMap.delete(item.uid);
              if (!latest.keys.includes(key)) latest.keys.push(key);
              saveNotified(latest);
              const activeTags = Array.from(latest.activeMap.keys()).map(
                (activeUid) => `orca-bot-chat-${activeUid}`
              );
              await sendDismissToSubs(subs, item.uid, activeTags, goneEndpoints);
            } else if (!latest.keys.includes(key)) {
              latest.keys.push(key);
              if (deliveredAny) latest.activeMap.set(item.uid, activeRecord);
              saveNotified(latest);
            }
          }
          if (goneEndpoints.size > 0) {
            saveSubscriptions(subs.filter((sub) => !goneEndpoints.has(sub.endpoint)));
          }
          return;
        }
        if (deliveredAny || allGone) {
          addKey(key);
          if (deliveredAny) {
            activeMap.set(item.uid, activeRecord);
            stateChanged = true;
          }
          saveState();
        }
      }
      if (stateChanged) saveState();
      if (goneEndpoints.size > 0) {
        saveSubscriptions(subs.filter((sub) => !goneEndpoints.has(sub.endpoint)));
      }
    } finally {
      scanning = false;
    }
  }
  async function markHandled({ uid, keys = [], dismiss = false } = {}) {
    generation += 1;
    const notified = loadNotified();
    const candidateKeys = new Set(keys.filter((key) => typeof key === "string" && key.length > 0));
    const activeRecord = notified.activeMap.get(uid);
    if (candidateKeys.size === 0 && activeRecord?.key) {
      candidateKeys.add(activeRecord.key);
    }
    let changed = false;
    for (const key of candidateKeys) {
      if (notified.keys.includes(key)) continue;
      notified.keys.push(key);
      changed = true;
    }
    if (candidateKeys.size === 0 && uid) {
      if (!notified.handledUids.has(uid)) {
        notified.handledUids.add(uid);
        changed = true;
      }
    }
    let shouldDismiss = false;
    if (dismiss && activeRecord) {
      notified.activeMap.delete(uid);
      shouldDismiss = true;
      changed = true;
    }
    if (changed) saveNotified(notified);
    if (shouldDismiss) {
      const subs = loadSubscriptions();
      if (subs.length > 0) {
        const goneEndpoints = /* @__PURE__ */ new Set();
        const activeTags = Array.from(notified.activeMap.keys()).map(
          (activeUid) => `orca-bot-chat-${activeUid}`
        );
        await sendDismissToSubs(subs, uid, activeTags, goneEndpoints);
        if (goneEndpoints.size > 0) {
          saveSubscriptions(subs.filter((sub) => !goneEndpoints.has(sub.endpoint)));
        }
      }
    }
  }
  return {
    publicKey: () => ensureVapid().publicKeyB64,
    subscribe,
    unsubscribe,
    isSubscribed,
    sendTest,
    scanOnce,
    markHandled
  };
}
function extractVisualDirectives(rawText) {
  const visuals = [];
  const lines = String(rawText ?? "").split("\n");
  const kept = [];
  for (const line of lines) {
    const m = line.trim().match(/^::orca-visual\{([^}]+)\}$/);
    if (!m) {
      kept.push(line);
      continue;
    }
    const attrs = m[1];
    const fileMatch = attrs.match(/file="([a-zA-Z0-9._-]+\.html)"/);
    if (!fileMatch) {
      kept.push(line);
      continue;
    }
    const titleMatch = attrs.match(/title="([^"]+)"/);
    visuals.push({
      file: fileMatch[1],
      title: titleMatch ? titleMatch[1] : fileMatch[1]
    });
  }
  return {
    cleanText: kept.join("\n").trim(),
    visuals
  };
}
function summarizeAgentMailItem(body, rawText) {
  const text = String(rawText || "");
  const fromMatch = text.match(/^\s*────\s*From:\s*([^\n─]+?)\s*────/m);
  const subjMatch = text.match(/^\s*Subject:\s*(.+)$/m);
  const eventMatch = text.match(/^\s*\[Orca event:\s*([^\]]+)\]/m);
  let sender = "";
  if (fromMatch) {
    sender = fromMatch[1].replace(/\s*\([^)]*\)\s*/g, " ").replace(/\[HIGH\]/gi, "").trim();
    if (/^ORCA:ITEMS$/i.test(sender)) sender = "Items";
    else if (/^STRUCTWORKER_/i.test(sender)) sender = "Worker";
    else if (/^ORCA_SESSION_ID:/i.test(sender)) sender = "Bot";
  } else if (Array.isArray(body?.from?.senders) && body.from.senders[0]?.label) {
    sender = String(body.from.senders[0].label);
  }
  if (eventMatch) {
    return eventMatch[1].trim();
  }
  if (subjMatch) {
    const subj = subjMatch[1].trim();
    return sender ? `${sender} \xB7 ${subj}` : subj;
  }
  const cleaned = stripOrcaSystemEnvelope(text).replace(/\s+/g, " ").trim();
  const short = cleaned.length > 72 ? `${cleaned.slice(0, 72)}\u2026` : cleaned;
  return sender && short ? `${sender} \xB7 ${short}` : short || sender;
}
function isAgentOrSystemUserMessage(body, rawText) {
  if (body?.from && typeof body.from === "object" && body.from.kind === "agent") {
    return true;
  }
  if (body?.origin === "automation" || body?.origin === "bot-created") {
    return true;
  }
  const t = String(rawText || "");
  return /^\s*────\s*From:/m.test(t) || /^\s*\[Orca event:/m.test(t);
}
function extractFileAttachmentLines(rawText, registerAttachmentPath) {
  const files = [];
  const inlineImages = [];
  const keptLines = [];
  for (const line of String(rawText || "").split("\n")) {
    const m = line.trim().match(/^\[(?:Attachment|\u6DFB\u4ED8\u30D5\u30A1\u30A4\u30EB):\s*(.+?)\s*\(([^()]+)\)\]$/);
    if (m && m[1]) {
      files.push({ name: m[1].trim() });
      continue;
    }
    const imgM = line.trim().match(/^\[Attachment:\s*image\/[a-zA-Z0-9.+_-]+\s*\(([^()]+)\)\]$/i);
    if (imgM && imgM[1] && typeof registerAttachmentPath === "function") {
      const p = imgM[1].trim();
      const proxied = registerAttachmentPath(p);
      if (proxied) {
        inlineImages.push({ url: proxied, alt: basename2(p.replace(/\\/g, "/")) || "image" });
        continue;
      }
    }
    keptLines.push(line);
  }
  return {
    textWithoutFiles: keptLines.join("\n").trim(),
    files,
    inlineImages
  };
}
function rewriteLocalMarkdownImages(rawText, registerAttachmentPath) {
  if (!rawText || typeof registerAttachmentPath !== "function") return rawText;
  return String(rawText).replace(
    /!\[([^\]]*)\]\(((?:file:\/\/)?\/[^\s)]+\.(?:png|jpe?g|gif|webp|svg|bmp|ico))\)/gi,
    (full, alt, rawTarget) => {
      const fsPath = rawTarget.startsWith("file://") ? decodeURIComponent(rawTarget.slice("file://".length)) : rawTarget;
      const proxied = registerAttachmentPath(fsPath);
      if (!proxied) return full;
      return `![${alt || basename2(fsPath) || "image"}](${proxied})`;
    }
  );
}
function truncateStepDetail(value, maxLen = 110) {
  const clean = String(value || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}\u2026` : clean;
}
function summarizeToolStepDetail(input) {
  if (!input || typeof input !== "object") return "";
  const summary = input.description || input.toolSummary || input.Description;
  if (typeof summary === "string" && summary.trim()) {
    return truncateStepDetail(summary);
  }
  const rawPath = input.Path || input.file_path || input.path || input.ScriptPath;
  if (typeof rawPath === "string" && rawPath.trim()) {
    return truncateStepDetail(basename2(rawPath.replace(/\\/g, "/")) || rawPath);
  }
  const rawCmd = input.command || input.CommandLine || input.query || input.url || input.Prompt;
  if (typeof rawCmd === "string" && rawCmd.trim()) {
    const firstLine = rawCmd.trim().split("\n")[0] || "";
    return truncateStepDetail(firstLine, 96);
  }
  return "";
}
function extractBlocksImages(blocks, registerAttachmentPath) {
  const images = [];
  for (const b of blocks) {
    if (!b || b.type !== "image-ref") continue;
    if (typeof b.url === "string" && b.url.startsWith("data:image/")) {
      images.push({ url: b.url, alt: typeof b.alt === "string" && b.alt ? b.alt : "image" });
    } else if (typeof b.path === "string" && b.path && typeof registerAttachmentPath === "function") {
      const proxiedUrl = registerAttachmentPath(b.path);
      if (proxiedUrl) {
        const alt = typeof b.alt === "string" && b.alt ? b.alt : basename2(b.path.replace(/\\/g, "/")) || "image";
        images.push({ url: proxiedUrl, alt });
      }
    }
  }
  return images;
}
function normalizeChatThreadItems(rawItems, { registerAttachmentPath, queuedMessages } = {}) {
  const entries = [];
  let pendingTools = [];
  let pendingSteps = [];
  let pendingActivityCount = 0;
  let activityStartId = "";
  const flushActivity = () => {
    if (pendingActivityCount === 0) return;
    entries.push({
      id: `act-${activityStartId}`,
      kind: "activity",
      count: pendingActivityCount,
      tools: Array.from(new Set(pendingTools)).slice(0, 5),
      ...pendingSteps.length > 0 ? { steps: pendingSteps } : {}
    });
    pendingTools = [];
    pendingSteps = [];
    pendingActivityCount = 0;
    activityStartId = "";
  };
  for (const item of rawItems ?? []) {
    const body = item?.body;
    if (!body || typeof body !== "object") continue;
    const itemId = String(item.itemId || `it-${entries.length}`);
    const rawObservedAt = Number(item?.observedAt);
    const observedAt = Number.isFinite(rawObservedAt) && rawObservedAt > 0 ? rawObservedAt : void 0;
    if (body.kind === "tool-call" || body.kind === "diff" || body.kind === "message" && body.role === "reasoning") {
      if (!activityStartId) activityStartId = itemId;
      pendingActivityCount += 1;
      if (body.kind === "tool-call") {
        const toolName = typeof body.name === "string" && body.name ? body.name : "tool";
        pendingTools.push(toolName);
        if (pendingSteps.length < 24) {
          pendingSteps.push({
            kind: "tool",
            label: toolName,
            detail: summarizeToolStepDetail(body.input)
          });
        }
      } else if (body.kind === "diff") {
        const rawDiffPath = typeof body.path === "string" ? body.path : "";
        if (pendingSteps.length < 24) {
          pendingSteps.push({
            kind: "diff",
            label: "diff",
            detail: truncateStepDetail(
              basename2(rawDiffPath.replace(/\\/g, "/")) || rawDiffPath
            )
          });
        }
      } else if (pendingSteps.length < 24) {
        const rBlocks = Array.isArray(body.blocks) ? body.blocks : [];
        const rText = rBlocks.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text).join(" ").trim();
        if (rText) {
          pendingSteps.push({
            kind: "thought",
            label: "Thinking",
            detail: truncateStepDetail(rText, 120)
          });
        }
      }
      continue;
    }
    if (body.kind === "message" && (body.role === "user" || body.role === "assistant")) {
      const blocks = Array.isArray(body.blocks) ? body.blocks : [];
      const joined = blocks.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n").trim();
      const images = extractBlocksImages(blocks, registerAttachmentPath);
      if (body.role === "user") {
        if (isAgentOrSystemUserMessage(body, joined)) {
          const summary = summarizeAgentMailItem(body, joined);
          if (!summary) continue;
          flushActivity();
          entries.push({
            id: itemId,
            kind: "mail",
            summary,
            ...observedAt !== void 0 ? { observedAt } : {}
          });
          continue;
        }
        const rawCleaned = stripOrcaSystemEnvelope(joined);
        const { textWithoutFiles, files, inlineImages } = extractFileAttachmentLines(
          rawCleaned,
          registerAttachmentPath
        );
        const finalUserText = rewriteLocalMarkdownImages(textWithoutFiles, registerAttachmentPath);
        const allUserImages = [...images, ...inlineImages];
        if (!finalUserText && allUserImages.length === 0 && files.length === 0) continue;
        flushActivity();
        entries.push({
          id: itemId,
          kind: "message",
          role: "user",
          text: finalUserText,
          visuals: [],
          ...allUserImages.length > 0 ? { images: allUserImages } : {},
          ...files.length > 0 ? { files } : {},
          ...observedAt !== void 0 ? { observedAt } : {}
        });
      } else {
        if ((!joined || joined === "NO_REPLY") && images.length === 0) continue;
        const { cleanText, visuals } = extractVisualDirectives(joined === "NO_REPLY" ? "" : joined);
        const rewrittenText = rewriteLocalMarkdownImages(cleanText, registerAttachmentPath);
        if (!rewrittenText && visuals.length === 0 && images.length === 0) continue;
        flushActivity();
        entries.push({
          id: itemId,
          kind: "message",
          role: "assistant",
          text: rewrittenText,
          visuals,
          ...images.length > 0 ? { images } : {},
          ...observedAt !== void 0 ? { observedAt } : {}
        });
      }
    }
  }
  flushActivity();
  if (Array.isArray(queuedMessages)) {
    queuedMessages.forEach((qm, idx) => {
      if (!qm || typeof qm !== "object") return;
      if (qm.state === "withdrawn" || qm.state === "dispatched") return;
      const qBody = qm.body;
      const blocks = Array.isArray(qBody?.blocks) ? qBody.blocks : [];
      const joined = blocks.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n").trim();
      const images = extractBlocksImages(blocks, registerAttachmentPath);
      const rawCleaned = stripOrcaSystemEnvelope(joined);
      const { textWithoutFiles, files, inlineImages } = extractFileAttachmentLines(
        rawCleaned,
        registerAttachmentPath
      );
      const finalUserText = rewriteLocalMarkdownImages(textWithoutFiles, registerAttachmentPath);
      const allUserImages = [...images, ...inlineImages];
      if (!finalUserText && allUserImages.length === 0 && files.length === 0) return;
      const queuedMessageId = typeof qm.messageId === "string" && qm.messageId.trim() ? qm.messageId.trim() : void 0;
      entries.push({
        id: `queued-${String(qm.messageId || idx)}`,
        ...queuedMessageId ? { queuedMessageId } : {},
        kind: "message",
        role: "user",
        queued: true,
        text: finalUserText,
        visuals: [],
        ...allUserImages.length > 0 ? { images: allUserImages } : {},
        ...files.length > 0 ? { files } : {}
      });
    });
  }
  return entries;
}
function isAssistantMessageEntry(entry) {
  return entry?.kind === "message" && entry.role === "assistant" && typeof entry.id === "string" && entry.id.length > 0;
}
function isUserMessageEntry(entry) {
  return entry?.kind === "message" && entry.role === "user";
}
function computeFirstUnreadEntryId(entries, previousSeenEntryId, unreadHint, acknowledgedAt = 0) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const firstAssistantAfter = (startIndex) => {
    for (let i = startIndex + 1; i < entries.length; i += 1) {
      if (isAssistantMessageEntry(entries[i])) return entries[i].id;
    }
    return null;
  };
  const hasAssistantObservedAt = entries.some(
    (entry) => isAssistantMessageEntry(entry) && typeof entry.observedAt === "number" && Number.isFinite(entry.observedAt)
  );
  if (Number.isFinite(acknowledgedAt) && acknowledgedAt > 0 && hasAssistantObservedAt) {
    for (const entry of entries) {
      if (!isAssistantMessageEntry(entry)) continue;
      if (typeof entry.observedAt === "number" && Number.isFinite(entry.observedAt) && entry.observedAt > acknowledgedAt) {
        return entry.id;
      }
    }
    return null;
  }
  if (previousSeenEntryId) {
    const seenIndex = entries.findIndex((entry) => entry.id === previousSeenEntryId);
    if (seenIndex !== -1) return firstAssistantAfter(seenIndex);
  }
  if (!unreadHint) return null;
  let lastBoundaryIndex = -1;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (isUserMessageEntry(entries[i]) || entries[i]?.kind === "mail") {
      lastBoundaryIndex = i;
      break;
    }
  }
  if (lastBoundaryIndex !== -1) return firstAssistantAfter(lastBoundaryIndex);
  let lastAssistantIndex = -1;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (isAssistantMessageEntry(entries[i])) {
      lastAssistantIndex = i;
      break;
    }
  }
  if (lastAssistantIndex === -1) return null;
  let runStart = lastAssistantIndex;
  while (runStart > 0 && isAssistantMessageEntry(entries[runStart - 1])) {
    runStart -= 1;
  }
  return entries[runStart].id;
}
function injectVisualPointerBridge(html, frameId) {
  const id = String(frameId || "");
  if (!id) return html;
  const safeId = JSON.stringify(id);
  const script = `<script>(function(){
    var id = ${safeId};
    if (!id) return;
    var active = null, startX = 0, startY = 0, suppressClick = false;
    function scrollableX(el) {
      for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 2) {
          var ox = getComputedStyle(n).overflowX;
          if (ox === 'auto' || ox === 'scroll') return true;
        }
      }
      var se = document.scrollingElement || document.documentElement;
      if (se && se.scrollWidth > se.clientWidth + 2) {
        var sox = getComputedStyle(se).overflowX;
        if (sox === 'auto' || sox === 'scroll') return true;
      }
      return false;
    }
    function excluded(el) {
      if (!el || typeof el.closest !== 'function') return false;
      if (el.closest('textarea, input, select')) return true;
      if (el.closest('[contenteditable]:not([contenteditable="false"])')) return true;
      return scrollableX(el);
    }
    function send(phase, pid, e) {
      if (!e) return;
      var x = typeof e.clientX === 'number' ? e.clientX : 0;
      var y = typeof e.clientY === 'number' ? e.clientY : 0;
      var screenX = typeof e.screenX === 'number' ? e.screenX : x;
      var screenY = typeof e.screenY === 'number' ? e.screenY : y;
      try {
        parent.postMessage({__orcaVisualPointer: {id: id, phase: phase, pointerId: pid, x: x, y: y, sx: screenX, sy: screenY}}, '*');
      } catch (err) {}
    }
    function markHorizontalMove(x, y) {
      if (suppressClick) return;
      var dx = x - startX;
      var dy = y - startY;
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) suppressClick = true;
    }
    function start(pid, e) {
      if (active !== null) return;
      if (excluded(e.target)) return;
      active = pid;
      startX = typeof e.clientX === 'number' ? e.clientX : 0;
      startY = typeof e.clientY === 'number' ? e.clientY : 0;
      try {
        var t = e.target;
        if (t && typeof t.setPointerCapture === 'function') t.setPointerCapture(pid);
      } catch (err) {}
      send('down', pid, e);
    }
    function move(pid, e) {
      if (active !== pid) return;
      markHorizontalMove(typeof e.clientX === 'number' ? e.clientX : 0, typeof e.clientY === 'number' ? e.clientY : 0);
      send('move', pid, e);
    }
    function end(pid, phase, e) {
      if (active !== pid) return;
      active = null;
      send(phase, pid, e);
    }
    if (window.PointerEvent) {
      document.addEventListener('pointerdown', function(e) {
        suppressClick = false;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        start(e.pointerId, e);
      }, true);
      document.addEventListener('pointermove', function(e) { move(e.pointerId, e); }, true);
      document.addEventListener('pointerup', function(e) { end(e.pointerId, 'up', e); }, true);
      document.addEventListener('pointercancel', function(e) { end(e.pointerId, 'cancel', e); }, true);
    } else {
      var touching = false;
      document.addEventListener('touchstart', function(e) {
        suppressClick = false;
        if (touching || e.touches.length !== 1) return;
        if (excluded(e.target)) return;
        touching = true;
        active = 'touch';
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        send('down', 'touch', e.touches[0]);
      }, {capture: true, passive: true});
      document.addEventListener('touchmove', function(e) {
        if (!touching || e.touches.length !== 1) return;
        markHorizontalMove(e.touches[0].clientX, e.touches[0].clientY);
        send('move', 'touch', e.touches[0]);
      }, {capture: true, passive: true});
      document.addEventListener('touchend', function(e) {
        if (!touching || e.changedTouches.length === 0) return;
        touching = false;
        active = null;
        send('up', 'touch', e.changedTouches[0]);
      }, true);
      document.addEventListener('touchcancel', function(e) {
        if (!touching || e.changedTouches.length === 0) return;
        touching = false;
        active = null;
        send('cancel', 'touch', e.changedTouches[0]);
      }, true);
    }
    document.addEventListener('click', function(e) {
      if (!suppressClick) return;
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  })();</script>`;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}${script}`);
  }
  return `${script}${html}`;
}
function createInboxHttpServer({
  distDir,
  stateDir,
  publicOrigin,
  checkAccess,
  rpcClient,
  sqlitePath,
  expectedUserVersion = 8,
  pushSender,
  usageCollector,
  linkIconLoader,
  pushCoordinator,
  deferredStore,
  vapidKeyFile,
  demo = false,
  log = (line) => console.log(line)
}) {
  const resolvedDist = realpathSync2(resolve(distDir));
  const resolvedStateDir = resolve(stateDir || join7(homedir7(), ".local", "state", "orca-bot-chat"));
  let latestImagePaths = /* @__PURE__ */ new Map();
  let latestAvatarPaths = /* @__PURE__ */ new Map();
  let latestRemoteAvatars = /* @__PURE__ */ new Map();
  const knownBotNames = /* @__PURE__ */ new Set();
  const remoteAvatarMemCache = /* @__PURE__ */ new Map();
  const linkIcons = linkIconLoader || createLinkIconLoader();
  const chatAttachmentTokens = /* @__PURE__ */ new Map();
  const lastSeenEntryByChat = /* @__PURE__ */ new Map();
  let avatarHydratePromise = null;
  let lastAvatarHydrateAt = 0;
  function computeBytesEtag(buf) {
    return `"${createHash4("sha256").update(buf).digest("hex").slice(0, 20)}"`;
  }
  function matchesIfNoneMatch(req, etag) {
    const raw = String(req.headers["if-none-match"] || "").trim();
    if (!raw) return false;
    if (raw === "*") return true;
    return raw.split(",").map((part) => part.trim().replace(/^W\//i, "")).includes(etag);
  }
  const staticFileCache = /* @__PURE__ */ new Map();
  function loadStaticEntry(real, stat2) {
    const cached = staticFileCache.get(real);
    if (cached && cached.mtimeMs === stat2.mtimeMs && cached.size === stat2.size) return cached;
    const bytes = readFileSync3(real);
    const entry = {
      mtimeMs: stat2.mtimeMs,
      size: stat2.size,
      bytes,
      etag: computeBytesEtag(bytes),
      compressed: /* @__PURE__ */ new Map()
    };
    staticFileCache.set(real, entry);
    return entry;
  }
  function compressedVariant(entry, encoding) {
    let pending = entry.compressed.get(encoding);
    if (!pending) {
      pending = encoding === "br" ? brotliCompressAsync(entry.bytes, {
        params: { [zlibConstants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY }
      }) : gzipAsync(entry.bytes);
      pending = pending.catch((error) => {
        entry.compressed.delete(encoding);
        throw error;
      });
      entry.compressed.set(encoding, pending);
    }
    return pending;
  }
  function variantEtag(etag, encoding) {
    return encoding ? `${etag.slice(0, -1)}-${encoding}"` : etag;
  }
  function mergeHydratedAvatars(result2) {
    if (result2?.bots && typeof result2.bots === "object") {
      for (const name of Object.keys(result2.bots)) {
        knownBotNames.add(name);
      }
    }
    if (Array.isArray(result2?.groups)) {
      for (const group of result2.groups) {
        if (group?.botId) knownBotNames.add(group.botId);
      }
    }
    if (result2?.avatarPathsByBot instanceof Map) {
      for (const [k, v] of result2.avatarPathsByBot) {
        latestAvatarPaths.set(k, v);
        knownBotNames.add(k);
      }
    }
    if (result2?.remoteAvatarBots instanceof Map) {
      for (const [k, v] of result2.remoteAvatarBots) {
        latestRemoteAvatars.set(k, v);
        knownBotNames.add(k);
      }
    }
    lastAvatarHydrateAt = Date.now();
  }
  async function ensureAvatarHydrated(botName) {
    if (latestAvatarPaths.has(botName) || latestRemoteAvatars.has(botName)) return;
    if (knownBotNames.has(botName)) return;
    if (!avatarHydratePromise && Date.now() - lastAvatarHydrateAt < 5e3) return;
    if (!avatarHydratePromise) {
      avatarHydratePromise = (async () => {
        try {
          const fresh = await rpcClient.fetchAllInbox();
          mergeHydratedAvatars(fresh);
        } catch {
          lastAvatarHydrateAt = Date.now();
        } finally {
          avatarHydratePromise = null;
        }
      })();
    }
    await avatarHydratePromise;
  }
  function registerChatAttachment(hostId, sessionId, filePath) {
    const token = createHash4("sha256").update(`${hostId}\0${sessionId}\0${filePath}`, "utf8").digest("hex").slice(0, 24);
    if (!chatAttachmentTokens.has(token) && chatAttachmentTokens.size >= MAX_CHAT_ATTACHMENT_TOKENS) {
      const oldest = chatAttachmentTokens.keys().next().value;
      if (oldest) chatAttachmentTokens.delete(oldest);
    }
    chatAttachmentTokens.set(token, { hostId, sessionId, path: filePath });
    return `./api/chats/${encodeURIComponent(sessionId)}/attachment?host=${encodeURIComponent(hostId)}&token=${token}`;
  }
  function loadDeferredMap() {
    if (typeof deferredStore?.load === "function") {
      const items = deferredStore.load();
      return items && typeof items === "object" ? { ...items } : {};
    }
    const saved = readSecretJson(resolvedStateDir, "deferred.json");
    if (!saved || typeof saved.items !== "object" || saved.items === null) return {};
    return { ...saved.items };
  }
  function saveDeferredMap(itemsObj) {
    if (typeof deferredStore?.save === "function") {
      deferredStore.save({ ...itemsObj });
      return;
    }
    writeSecretJson(resolvedStateDir, "deferred.json", { items: itemsObj });
  }
  const push = pushCoordinator || createPushCoordinator({
    stateDir: resolvedStateDir,
    rpcClient,
    pushSender,
    loadDeferredMap,
    vapidKeyFile
  });
  const collectUsage = typeof usageCollector === "function" ? usageCollector : createUsageCollector({ rpcClient, stateDir: resolvedStateDir });
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", CSP);
    const method = req.method || "GET";
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const locale = requestLocale(url, req);
    res.locale = locale;
    if (url.pathname === "/healthz" && method === "GET") {
      return sendJson(res, 200, { ok: true });
    }
    const gate = await checkAccess(req.rawHeaders, { remoteAddress: req.socket.remoteAddress });
    if (!gate.admitted) {
      const html = Buffer.from(renderDeniedPage(gate.deviceName, locale), "utf8");
      res.statusCode = 403;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Content-Length", String(html.length));
      res.end(method === "HEAD" ? void 0 : html);
      return;
    }
    if (method === "POST") {
      const origin = String(req.headers.origin || "");
      const ctype = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      if (origin !== publicOrigin) {
        return sendJson(res, 403, { ok: false, error: "Invalid request origin" });
      }
      if (ctype !== "application/json") {
        return sendJson(res, 415, { ok: false, error: "Content-Type must be application/json" });
      }
    }
    if (url.pathname === "/api/link-icon" && (method === "GET" || method === "HEAD")) {
      const iconUrl = url.searchParams.get("url");
      let icon = null;
      if (iconUrl) {
        try {
          icon = await linkIcons.getIcon(iconUrl);
        } catch {
          icon = null;
        }
      }
      if (!icon) {
        res.statusCode = 404;
        res.end();
        return;
      }
      res.statusCode = 200;
      res.setHeader("Content-Type", icon.contentType);
      res.setHeader("Content-Length", String(icon.data.length));
      res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      res.end(method === "HEAD" ? void 0 : icon.data);
      return;
    }
    if (url.pathname === "/api/inbox" && method === "GET") {
      try {
        if (rpcClient.needsPairing?.()) {
          return sendJson(res, 200, {
            ok: true,
            mode: demo ? "demo" : "live",
            ...demo ? { demo: true } : {},
            needsPairing: true,
            bots: {},
            items: [],
            failedBots: [],
            offlineHosts: []
          });
        }
        if (sqlitePath) {
          const ver = readSqliteUserVersion(sqlitePath);
          if (ver !== expectedUserVersion) {
            return sendJson(res, 503, {
              ok: false,
              code: "db_version_changed",
              error: `The Orca database format changed (user_version=${ver}, expected ${expectedUserVersion}). Stopped for safety.`
            });
          }
        }
        const {
          bots,
          items,
          failedBots = [],
          offlineHosts = [],
          imagePathsByUid,
          avatarPathsByBot,
          remoteAvatarBots
        } = await rpcClient.fetchAllInbox(void 0, {
          fresh: url.searchParams.get("fresh") === "1",
          locale
        });
        latestImagePaths = imagePathsByUid;
        mergeHydratedAvatars({ bots, avatarPathsByBot, remoteAvatarBots });
        const deferredMap = loadDeferredMap();
        let deferredDirty = false;
        const activeUids = /* @__PURE__ */ new Set();
        const decoratedItems = (items || []).map((item) => {
          if (item.status !== "needs_you") return item;
          activeUids.add(item.uid);
          const qKey = buildItemQuestionKey(item);
          const defEntry = deferredMap[item.uid];
          if (defEntry && typeof defEntry === "object") {
            if (isItemDeferred(deferredMap, item)) {
              return { ...item, questionKey: qKey, deferred: true };
            }
            delete deferredMap[item.uid];
            deferredDirty = true;
          }
          return { ...item, questionKey: qKey, deferred: false };
        });
        if (failedBots.length === 0 && offlineHosts.length === 0) {
          for (const savedUid of Object.keys(deferredMap)) {
            if (!activeUids.has(savedUid)) {
              delete deferredMap[savedUid];
              deferredDirty = true;
            }
          }
        }
        if (deferredDirty) {
          saveDeferredMap(deferredMap);
        }
        return sendJson(res, 200, {
          ok: true,
          mode: demo ? "demo" : "live",
          ...demo ? { demo: true } : {},
          deviceName: gate.device?.name ?? null,
          bots,
          items: decoratedItems,
          failedBots,
          offlineHosts
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not load items from Orca"
        });
      }
    }
    if (url.pathname === "/api/push/config" && method === "GET") {
      try {
        return sendJson(res, 200, { ok: true, publicKey: push.publicKey() });
      } catch {
        return sendJson(res, 500, { ok: false, error: "Could not prepare the notification key" });
      }
    }
    if (url.pathname === "/api/push/subscribe" && method === "POST") {
      try {
        const body = await readJsonBody(req);
        await push.subscribe(body, locale);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not save the notification subscription"
        });
      }
    }
    if (url.pathname === "/api/push/unsubscribe" && method === "POST") {
      try {
        const body = await readJsonBody(req);
        push.unsubscribe(body);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not remove the notification subscription"
        });
      }
    }
    if (url.pathname === "/api/push/status" && method === "POST") {
      try {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, subscribed: push.isSubscribed(body, locale) });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not check the subscription status"
        });
      }
    }
    if (url.pathname === "/api/push/test" && method === "POST") {
      try {
        const body = await readJsonBody(req);
        const result2 = await push.sendTest(body, locale);
        return sendJson(res, result2.status, { ok: result2.ok, error: result2.error });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not send the test notification"
        });
      }
    }
    const botAvatarMatch = url.pathname.match(/^\/api\/bots\/([^/]+)\/avatar$/);
    if (botAvatarMatch && (method === "GET" || method === "HEAD")) {
      const botName = decodeURIComponent(botAvatarMatch[1]);
      await ensureAvatarHydrated(botName);
      const avatarPath = latestAvatarPaths.get(botName);
      if (avatarPath) {
        try {
          const data = readFileSync3(avatarPath);
          const etag = computeBytesEtag(data);
          res.setHeader(
            "Cache-Control",
            "private, max-age=604800, stale-while-revalidate=2592000"
          );
          res.setHeader("ETag", etag);
          if (matchesIfNoneMatch(req, etag)) {
            res.statusCode = 304;
            res.end();
            return;
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", MIME_TYPES[extname2(avatarPath).toLowerCase()] || "image/png");
          res.setHeader("Content-Length", String(data.length));
          res.end(method === "HEAD" ? void 0 : data);
        } catch {
          res.statusCode = 404;
          res.end();
        }
        return;
      }
      const remoteMeta = latestRemoteAvatars.get(botName);
      if (remoteMeta && typeof rpcClient.readRemoteBotAvatar === "function") {
        const cacheKey = `${remoteMeta.hostId}:${remoteMeta.orcaBotId}:${remoteMeta.rev}`;
        try {
          let pngBuf = remoteAvatarMemCache.get(cacheKey);
          if (!pngBuf) {
            pngBuf = await rpcClient.readRemoteBotAvatar(remoteMeta);
            if (pngBuf) {
              if (remoteAvatarMemCache.size >= 32) {
                const oldest = remoteAvatarMemCache.keys().next().value;
                if (oldest) remoteAvatarMemCache.delete(oldest);
              }
              remoteAvatarMemCache.set(cacheKey, pngBuf);
            }
          }
          if (pngBuf) {
            res.statusCode = 200;
            res.setHeader("Cache-Control", "no-store");
            res.setHeader("Content-Type", "image/png");
            res.setHeader("Content-Length", String(pngBuf.length));
            res.end(method === "HEAD" ? void 0 : pngBuf);
            return;
          }
        } catch {
        }
      }
      res.statusCode = 404;
      res.end();
      return;
    }
    const imgMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/images\/(\d+)$/);
    if (imgMatch && (method === "GET" || method === "HEAD")) {
      const uid = decodeURIComponent(imgMatch[1]);
      const idx = Number.parseInt(imgMatch[2], 10);
      const list = latestImagePaths.get(uid);
      const entry = Array.isArray(list) ? list[idx] : null;
      if (!entry?.path) {
        res.statusCode = 404;
        res.end();
        return;
      }
      try {
        const { data, type } = entry.hostId ? await rpcClient.readRemoteImage(entry) : {
          data: readFileSync3(entry.path),
          type: MIME_TYPES[extname2(entry.path).toLowerCase()] || "application/octet-stream"
        };
        res.statusCode = 200;
        if (entry.hostId) res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", type);
        res.setHeader("Content-Length", String(data.length));
        res.end(method === "HEAD" ? void 0 : data);
      } catch {
        res.statusCode = 404;
        res.end();
      }
      return;
    }
    const markMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/mark$/);
    if (markMatch && method === "POST") {
      let hostId;
      let orcaBotId = "";
      try {
        const uid = decodeURIComponent(markMatch[1]);
        const body = await readJsonBody(req);
        if (!body?.orcaBotId) {
          return sendJson(res, 400, { ok: false, error: "orcaBotId is missing" });
        }
        hostId = typeof body.hostId === "string" && body.hostId ? body.hostId : void 0;
        orcaBotId = String(body.orcaBotId);
        const seen = typeof body.seen === "number" ? body.seen : void 0;
        await rpcClient.markItem({
          hostId,
          orcaBotId,
          uid,
          seen,
          unread: typeof body.unread === "number" ? body.unread : void 0
        });
        if (seen !== void 0) {
          const keys = typeof body.questionKey === "string" && body.questionKey ? [body.questionKey] : [];
          await push.markHandled({ uid, keys, dismiss: false });
        }
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        logFailedWrite(log, "mark", rpcClient, hostId, orcaBotId, err);
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not update the read state"
        });
      }
    }
    const laterMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/later$/);
    if (laterMatch && method === "POST") {
      try {
        const uid = decodeURIComponent(laterMatch[1]);
        const body = await readJsonBody(req);
        const deferred = Boolean(body?.deferred);
        const questionKey = typeof body?.questionKey === "string" ? body.questionKey : "";
        const deferredMap = loadDeferredMap();
        if (deferred) {
          deferredMap[uid] = { questionKey, deferredAt: Date.now() };
        } else {
          delete deferredMap[uid];
        }
        saveDeferredMap(deferredMap);
        if (deferred) {
          const keys = questionKey ? [questionKey] : [];
          await push.markHandled({ uid, keys, dismiss: true });
        }
        return sendJson(res, 200, { ok: true, deferred });
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not save the Later state"
        });
      }
    }
    const ansMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/answer$/);
    if (ansMatch && method === "POST") {
      let hostId;
      let orcaBotId = "";
      try {
        const uid = decodeURIComponent(ansMatch[1]);
        const body = await readJsonBody(req, MAX_CHAT_SEND_JSON_BYTES);
        orcaBotId = typeof body?.orcaBotId === "string" ? body.orcaBotId.trim() : "";
        const itemNumber = body?.itemNumber;
        const text = typeof body?.text === "string" ? body.text.trim() : "";
        const questionId = typeof body?.questionId === "string" && body.questionId ? body.questionId : void 0;
        const rawAttachments = Array.isArray(body?.attachments) ? body.attachments : [];
        if (rawAttachments.length > MAX_CHAT_ATTACHMENTS) {
          return sendJson(res, 400, { ok: false, error: "Up to 8 attachments at a time" });
        }
        const attachments = rawAttachments.map((att) => ({
          name: typeof att?.name === "string" ? att.name : "attachment",
          mimeType: typeof att?.mimeType === "string" ? att.mimeType : "application/octet-stream",
          contentBase64: typeof att?.contentBase64 === "string" ? att.contentBase64 : ""
        }));
        const requestInput = attachments.length > 0 ? `${uid}\0${questionId ?? ""}\0${text}\0${attachments.map(
          (att) => `${att.name}\0${att.mimeType}\0${createHash4("sha256").update(att.contentBase64, "utf8").digest("hex")}`
        ).join("\0")}` : `${uid}\0${questionId ?? ""}\0${text}`;
        const fallbackDigest = createHash4("sha256").update(requestInput, "utf8").digest("hex").slice(0, 24);
        const requestId = typeof body?.requestId === "string" && body.requestId ? body.requestId : `inbox-ans-${fallbackDigest}`;
        if (!orcaBotId || !itemNumber || !text && attachments.length === 0) {
          return sendJson(res, 400, { ok: false, error: "The reply is empty" });
        }
        hostId = typeof body?.hostId === "string" && body.hostId ? body.hostId.trim() : void 0;
        const result2 = await rpcClient.submitAnswer({
          hostId,
          orcaBotId,
          itemNumber,
          text,
          questionId,
          requestId,
          attachments
        });
        const deferredMap = loadDeferredMap();
        if (deferredMap[uid]) {
          delete deferredMap[uid];
          saveDeferredMap(deferredMap);
        }
        const keys = [];
        if (typeof body?.questionKey === "string" && body.questionKey) {
          keys.push(body.questionKey);
        }
        if (questionId) {
          keys.push(`${hostId || "local"}::${uid}::${questionId}`);
        }
        await push.markHandled({ uid, keys, dismiss: true });
        return sendJson(res, 200, { ok: true, eventId: result2?.eventId ?? null });
      } catch (err) {
        logFailedWrite(log, "answer", rpcClient, hostId, orcaBotId, err);
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not send"
        });
      }
    }
    if (url.pathname === "/api/chats" && method === "GET") {
      try {
        if (rpcClient.needsPairing?.()) {
          return sendJson(res, 200, { ok: true, needsPairing: true, groups: [], offlineHosts: [] });
        }
        if (typeof rpcClient.fetchAllChats !== "function") {
          return sendJson(res, 200, { ok: true, groups: [], offlineHosts: [] });
        }
        const resChats = await rpcClient.fetchAllChats(void 0, {
          fresh: url.searchParams.get("fresh") === "1",
          locale
        });
        mergeHydratedAvatars(resChats);
        return sendJson(res, 200, {
          ok: true,
          groups: resChats.groups ?? [],
          offlineHosts: resChats.offlineHosts ?? []
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not load the chat list"
        });
      }
    }
    if (url.pathname === "/api/chats/new" && method === "POST") {
      try {
        const body = await readJsonBody(req);
        const orcaBotId = typeof body?.orcaBotId === "string" ? body.orcaBotId.trim() : "";
        const hostId = typeof body?.hostId === "string" && body.hostId ? body.hostId.trim() : void 0;
        const isHome = Boolean(body?.isHome);
        if (!orcaBotId) {
          return sendJson(res, 400, { ok: false, error: "orcaBotId is missing" });
        }
        const created = isHome ? await rpcClient.openHomeChat({ hostId, orcaBotId }) : await rpcClient.startBotSubChat({ hostId, orcaBotId });
        return sendJson(res, 200, { ok: true, sessionId: created.sessionId });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not start a new thread"
        });
      }
    }
    const chatVisualFrameMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/visual\/frame$/);
    if (chatVisualFrameMatch && method === "GET") {
      try {
        const sessionId = decodeURIComponent(chatVisualFrameMatch[1]);
        const hostId = url.searchParams.get("host") || "local";
        const file = url.searchParams.get("file") || "";
        const colorMode = url.searchParams.get("mode") === "dark" ? "dark" : "light";
        const frameId = url.searchParams.get("id") || "";
        if (!/^[a-zA-Z0-9._-]+\.html$/.test(file)) {
          res.statusCode = 400;
          res.end();
          return;
        }
        const result2 = await rpcClient.readChatVisual({ hostId, sessionId, file });
        const doc = injectVisualPointerBridge(
          buildSandboxedVisualDocument(String(result2?.html ?? ""), {
            colorMode,
            frameId
          }),
          frameId
        );
        const body = Buffer.from(doc, "utf8");
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Content-Security-Policy", VISUAL_FRAME_CSP);
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Length", String(body.length));
        res.end(body);
      } catch {
        res.statusCode = 502;
        res.end();
      }
      return;
    }
    const chatVisualMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/visual$/);
    if (chatVisualMatch && method === "GET") {
      try {
        const sessionId = decodeURIComponent(chatVisualMatch[1]);
        const hostId = url.searchParams.get("host") || "local";
        const file = url.searchParams.get("file") || "";
        if (!/^[a-zA-Z0-9._-]+\.html$/.test(file)) {
          return sendJson(res, 400, { ok: false, error: "Invalid file name" });
        }
        const result2 = await rpcClient.readChatVisual({ hostId, sessionId, file });
        return sendJson(res, 200, { ok: true, html: result2.html });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not load the visual"
        });
      }
    }
    const chatAttachmentMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/attachment$/);
    if (chatAttachmentMatch && (method === "GET" || method === "HEAD")) {
      const sessionId = decodeURIComponent(chatAttachmentMatch[1]);
      const hostId = url.searchParams.get("host") || "local";
      const token = url.searchParams.get("token") || "";
      const entry = chatAttachmentTokens.get(token);
      if (!entry || entry.sessionId !== sessionId || entry.hostId !== hostId) {
        res.statusCode = 404;
        res.end();
        return;
      }
      try {
        const result2 = await rpcClient.readChatAttachment({ hostId, path: entry.path });
        res.statusCode = 200;
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Type", result2.mimeType || "image/png");
        res.setHeader("Content-Length", String(result2.data.length));
        res.end(method === "HEAD" ? void 0 : result2.data);
      } catch {
        res.statusCode = 404;
        res.end();
      }
      return;
    }
    if (url.pathname === "/api/voice/transcribe" && method === "POST") {
      try {
        const body = await readJsonBody(req, 4 * 1024 * 1024);
        const pcm16Base64 = typeof body?.pcm16Base64 === "string" ? body.pcm16Base64 : "";
        const sampleRate = typeof body?.sampleRate === "number" && Number.isFinite(body.sampleRate) ? body.sampleRate : 16e3;
        if (!pcm16Base64) {
          return sendJson(res, 400, { ok: false, error: "The audio data is empty" });
        }
        const out = await rpcClient.transcribeVoice({ pcm16Base64, sampleRate });
        return sendJson(res, 200, { ok: true, text: String(out?.text ?? "") });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not transcribe the audio"
        });
      }
    }
    const chatSeenMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/seen$/);
    if (chatSeenMatch && method === "POST") {
      try {
        const sessionId = decodeURIComponent(chatSeenMatch[1]);
        const body = await readJsonBody(req);
        const hostId = typeof body?.hostId === "string" && body.hostId ? body.hostId.trim() : "local";
        const orcaBotId = typeof body?.orcaBotId === "string" && body.orcaBotId ? body.orcaBotId.trim() : void 0;
        await rpcClient.markChatSeen({ hostId, orcaBotId, sessionId });
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not update the read state"
        });
      }
    }
    const chatCloseMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/close$/);
    if (chatCloseMatch && method === "POST") {
      try {
        const sessionId = decodeURIComponent(chatCloseMatch[1]);
        const body = await readJsonBody(req);
        const hostId = typeof body?.hostId === "string" && body.hostId ? body.hostId.trim() : "local";
        const orcaBotId = typeof body?.orcaBotId === "string" && body.orcaBotId ? body.orcaBotId.trim() : void 0;
        await rpcClient.closeBotSubChat({ hostId, orcaBotId, sessionId });
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not close the subchat"
        });
      }
    }
    const chatSendMatch = url.pathname.match(/^\/api\/chats\/([^/]+)\/send$/);
    if (chatSendMatch && method === "POST") {
      try {
        const sessionId = decodeURIComponent(chatSendMatch[1]);
        const body = await readJsonBody(req, MAX_CHAT_SEND_JSON_BYTES);
        const text = typeof body?.text === "string" ? body.text.trim() : "";
        const hostId = typeof body?.hostId === "string" && body.hostId ? body.hostId.trim() : "local";
        const orcaBotId = typeof body?.orcaBotId === "string" && body.orcaBotId ? body.orcaBotId.trim() : void 0;
        const rawAttachments = Array.isArray(body?.attachments) ? body.attachments : [];
        if (rawAttachments.length > MAX_CHAT_ATTACHMENTS) {
          return sendJson(res, 400, { ok: false, error: "Up to 8 attachments at a time" });
        }
        const attachments = rawAttachments.map((att) => ({
          name: typeof att?.name === "string" ? att.name : "attachment",
          mimeType: typeof att?.mimeType === "string" ? att.mimeType : "application/octet-stream",
          contentBase64: typeof att?.contentBase64 === "string" ? att.contentBase64 : ""
        }));
        if (!text && attachments.length === 0) {
          return sendJson(res, 400, { ok: false, error: "The message is empty" });
        }
        const sent = await rpcClient.sendChatMessage({
          hostId,
          orcaBotId,
          sessionId,
          text,
          attachments,
          clientOperationId: typeof body?.clientOperationId === "string" ? body.clientOperationId : void 0,
          expectedRuntimeFence: typeof body?.expectedRuntimeFence === "number" || typeof body?.expectedRuntimeFence === "string" ? body.expectedRuntimeFence : void 0
        });
        return sendJson(res, 200, { ok: true, operationId: sent?.operationId ?? null });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not send the message"
        });
      }
    }
    const chatQueuedMessageSendMatch = url.pathname.match(
      /^\/api\/chats\/([^/]+)\/queued-message-send$/
    );
    if (chatQueuedMessageSendMatch && method === "POST") {
      try {
        const sessionId = decodeURIComponent(chatQueuedMessageSendMatch[1]);
        const body = await readJsonBody(req);
        const hostId = typeof body?.hostId === "string" && body.hostId ? body.hostId.trim() : "local";
        const orcaBotId = typeof body?.orcaBotId === "string" && body.orcaBotId ? body.orcaBotId.trim() : void 0;
        const messageId = typeof body?.messageId === "string" && body.messageId.trim() ? body.messageId.trim() : "";
        if (!messageId) {
          return sendJson(res, 400, { ok: false, error: "No queued message specified" });
        }
        await rpcClient.sendQueuedMessage({
          hostId,
          orcaBotId,
          sessionId,
          messageId,
          clientOperationId: typeof body?.clientOperationId === "string" ? body.clientOperationId : void 0,
          expectedRuntimeFence: typeof body?.expectedRuntimeFence === "number" || typeof body?.expectedRuntimeFence === "string" ? body.expectedRuntimeFence : void 0
        });
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not send the queued message"
        });
      }
    }
    const chatThreadMatch = url.pathname.match(/^\/api\/chats\/([^/]+)$/);
    if (chatThreadMatch && method === "GET") {
      try {
        const sessionId = decodeURIComponent(chatThreadMatch[1]);
        const hostId = url.searchParams.get("host") || "local";
        const thread = await rpcClient.fetchChatThread({
          hostId,
          sessionId,
          limit: 160,
          locale
        });
        const entries = Array.isArray(thread.entries) ? thread.entries : normalizeChatThreadItems(thread.rawItems, {
          queuedMessages: thread.queuedMessages,
          registerAttachmentPath: (filePath) => registerChatAttachment(hostId, thread.sessionId || sessionId, filePath)
        });
        const resolvedSessionId = thread.sessionId || sessionId;
        const seenKey = `${hostId}\0${resolvedSessionId}`;
        const acknowledgedAt = typeof thread.acknowledgedAt === "number" && Number.isFinite(thread.acknowledgedAt) && thread.acknowledgedAt > 0 ? thread.acknowledgedAt : 0;
        const firstUnreadEntryId = computeFirstUnreadEntryId(
          entries,
          lastSeenEntryByChat.get(seenKey) ?? null,
          url.searchParams.get("unread") === "1",
          acknowledgedAt
        );
        const submissions = Array.isArray(thread.submissions) ? thread.submissions.filter(
          (entry) => entry && typeof entry.clientMessageId === "string" && entry.clientMessageId
        ).map((entry) => ({
          clientMessageId: entry.clientMessageId,
          dispatchState: typeof entry.dispatchState === "string" ? entry.dispatchState : "",
          providerItemId: typeof entry.providerItemId === "string" && entry.providerItemId ? entry.providerItemId : null
        })) : [];
        const tailEntryId = entries.length > 0 ? entries[entries.length - 1]?.id : null;
        if (typeof tailEntryId === "string" && tailEntryId) {
          lastSeenEntryByChat.set(seenKey, tailEntryId);
        } else if (entries.length === 0) {
          lastSeenEntryByChat.delete(seenKey);
        }
        return sendJson(res, 200, {
          ok: true,
          sessionId: resolvedSessionId,
          fence: thread.fence ?? null,
          working: Boolean(thread.working),
          queuedMessageSendSupported: Boolean(thread.queuedMessageSendSupported),
          entries,
          submissions,
          firstUnreadEntryId
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not load the thread"
        });
      }
    }
    if (url.pathname === "/api/usage" && method === "GET") {
      try {
        if (rpcClient.needsPairing?.()) {
          return sendJson(res, 200, {
            ok: true,
            needsPairing: true,
            updatedAt: Date.now(),
            indexing: false,
            pending: false,
            dailyUsage: null,
            providers: []
          });
        }
        const snapshot = await collectUsage({
          fresh: url.searchParams.get("fresh") === "1",
          locale
        });
        const safeProviders = (snapshot?.providers ?? []).map((p) => {
          const {
            email: _email,
            apiKey: _key,
            accountId: _accountId,
            workspaceId: _workspaceId,
            orgId: _orgId,
            ...rest
          } = p;
          return rest;
        });
        return sendJson(res, 200, {
          ok: true,
          updatedAt: snapshot?.updatedAt ?? Date.now(),
          indexing: Boolean(snapshot?.indexing),
          pending: Boolean(snapshot?.pending),
          dailyUsage: snapshot?.dailyUsage ?? null,
          providers: safeProviders
        });
      } catch (err) {
        return sendJson(res, 502, {
          ok: false,
          error: err instanceof Error ? err.message : "Could not load usage"
        });
      }
    }
    if (method !== "GET" && method !== "HEAD") {
      res.statusCode = 405;
      res.end();
      return;
    }
    const relPath = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (relPath.includes("\0") || relPath.split("/").includes("..")) {
      res.statusCode = 404;
      res.end();
      return;
    }
    const candidate = resolve(resolvedDist, relPath);
    if (candidate !== resolvedDist && !candidate.startsWith(resolvedDist + sep3)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    try {
      const real = realpathSync2(candidate);
      const stat2 = statSync2(real);
      if (!real.startsWith(resolvedDist + sep3) || !stat2.isFile()) {
        res.statusCode = 404;
        res.end();
        return;
      }
      const entry = loadStaticEntry(real, stat2);
      const ext = extname2(real).toLowerCase();
      const compressible = COMPRESSIBLE_EXTENSIONS.has(ext);
      const encoding = compressible ? chooseContentEncoding(req.headers["accept-encoding"]) : null;
      const etag = variantEtag(entry.etag, encoding);
      if (compressible) res.setHeader("Vary", "Accept-Encoding");
      if (encoding) res.setHeader("Content-Encoding", encoding);
      if (relPath.startsWith("assets/")) {
        res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
        res.setHeader("ETag", etag);
        if (matchesIfNoneMatch(req, etag)) {
          res.statusCode = 304;
          res.end();
          return;
        }
      } else if (/\.(?:png|svg|ico|webp|webmanifest)$/i.test(relPath)) {
        res.setHeader(
          "Cache-Control",
          "private, max-age=86400, stale-while-revalidate=604800"
        );
        res.setHeader("ETag", etag);
        if (matchesIfNoneMatch(req, etag)) {
          res.statusCode = 304;
          res.end();
          return;
        }
      }
      const payload = encoding ? await compressedVariant(entry, encoding) : entry.bytes;
      res.statusCode = 200;
      if (relPath === "sw.js") {
        res.setHeader("Service-Worker-Allowed", "/");
      }
      res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
      res.setHeader("Content-Length", String(payload.length));
      res.end(method === "HEAD" ? void 0 : payload);
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  server.scanPushOnce = () => push.scanOnce();
  return server;
}
if (process.argv[1] && basename2(process.argv[1]) === "index.mjs" && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const home = homedir7();
  const host = process.env.ORCA_BOT_CHAT_HOST || "127.0.0.1";
  const port = Number.parseInt(process.env.ORCA_BOT_CHAT_PORT || "19900", 10);
  const bindHost = host === "::1" ? "[::1]" : host;
  const publicOrigin = (process.env.ORCA_BOT_CHAT_PUBLIC_ORIGIN || `http://${bindHost}:${port}`).replace(/\/+$/, "");
  const distDir = process.env.ORCA_BOT_CHAT_DIST || join7(home, ".local", "share", "orca-bot-chat", "web");
  const stateDir = process.env.ORCA_BOT_CHAT_STATE || join7(home, ".local", "state", "orca-bot-chat");
  const pairingFile = process.env.ORCA_BOT_CHAT_PAIRING || join7(stateDir, "pairing.json");
  const environmentsFile = process.env.ORCA_BOT_CHAT_ENVIRONMENTS || join7(home, ".config", "orca", "orca-environments.json");
  const accessConfigFile = resolveAccessConfigPath({ home });
  const sqlitePath = process.env.ORCA_BOT_CHAT_SQLITE || join7(home, ".config", "orca", "bot-items.sqlite");
  const scanIntervalMs = Number.parseInt(process.env.ORCA_BOT_CHAT_PUSH_INTERVAL_MS || "15000", 10);
  if (host !== "127.0.0.1" && host !== "::1") {
    throw new Error("Orca Bot Chat server must bind only to loopback behind Tailscale Serve");
  }
  const ownerLogin = ownerLoginFromTailscale();
  const checkAccess = createAccessGate({
    ownerLogin,
    accessConfigFile
  });
  const rpcClient = new OrcaMultiHostClient({
    pairingFilePath: pairingFile,
    environmentsFilePath: environmentsFile
  });
  const server = createInboxHttpServer({
    distDir,
    stateDir,
    publicOrigin,
    checkAccess,
    rpcClient,
    sqlitePath,
    expectedUserVersion: 8
  });
  server.listen(port, host, () => {
    console.log(`orca-bot-chat: listening on http://${host}:${port} (public: ${publicOrigin})`);
    void server.scanPushOnce().catch(() => {
    });
    if (scanIntervalMs > 0) {
      const timer = setInterval(() => {
        void server.scanPushOnce().catch(() => {
        });
      }, scanIntervalMs);
      timer.unref();
    }
  });
}

// server/pair.mjs
import { spawnSync } from "node:child_process";
var PairingError = class extends Error {
  constructor(reason) {
    super(reason);
    this.name = "PairingError";
    this.reason = reason;
  }
};
function parsePairingUrl(pairingUrl) {
  if (typeof pairingUrl !== "string" || !pairingUrl.trim()) {
    throw new PairingError("invalid");
  }
  let parsed;
  try {
    parsed = new URL(pairingUrl.trim());
  } catch {
    throw new PairingError("invalid");
  }
  if (parsed.protocol !== "orca:" || parsed.hostname !== "pair") {
    throw new PairingError("invalid");
  }
  const code = parsed.searchParams.get("code");
  if (!code) throw new PairingError("invalid");
  let offer;
  try {
    offer = JSON.parse(Buffer.from(code, "base64url").toString("utf8"));
  } catch {
    throw new PairingError("invalid");
  }
  const endpoint = typeof offer?.endpoint === "string" ? offer.endpoint.trim() : "";
  const publicKeyB64 = typeof offer?.publicKeyB64 === "string" ? offer.publicKeyB64.trim() : "";
  const deviceToken = typeof offer?.deviceToken === "string" ? offer.deviceToken.trim() : "";
  if (!/^wss?:\/\//i.test(endpoint) || !publicKeyB64 || !deviceToken) {
    throw new PairingError("invalid");
  }
  try {
    if (Buffer.from(publicKeyB64, "base64").byteLength < 32) {
      throw new Error("short key");
    }
  } catch {
    throw new PairingError("invalid");
  }
  return { endpoint, publicKeyB64, deviceToken };
}
function requestPairingOffer({ env = process.env, spawn = spawnSync } = {}) {
  const result2 = spawn("orca", ["pair", "--rotate", "--json"], {
    encoding: "utf8",
    env,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 2e4,
    windowsHide: true
  });
  if (result2?.error?.code === "ENOENT") {
    throw new PairingError("orca-missing");
  }
  let parsed = null;
  try {
    parsed = JSON.parse(String(result2?.stdout || ""));
  } catch {
  }
  if (parsed?.error) {
    if (parsed.error.code === "runtime_unavailable") {
      throw new PairingError("orca-not-running");
    }
    throw new PairingError("failed");
  }
  if (result2?.status !== 0 || parsed?.ok !== true) {
    throw new PairingError("failed");
  }
  return parsePairingUrl(parsed.result?.pairingUrl);
}

// server/cli.mjs
function resolveDefaultPackageRoot() {
  const raw = import.meta.url;
  if (typeof raw === "string" && raw.startsWith("file://")) {
    try {
      return dirname4(dirname4(fileURLToPath2(raw.split("?")[0])));
    } catch {
    }
  }
  return process.cwd();
}
var PACKAGE_ROOT = resolveDefaultPackageRoot();
function resolveDefaultDistDir(packageRoot) {
  const raw = import.meta.url;
  if (typeof raw === "string" && raw.startsWith("file://")) {
    try {
      const moduleDir = dirname4(fileURLToPath2(raw.split("?")[0]));
      if (moduleDir === join8(packageRoot, "plugin")) {
        const webDir = join8(moduleDir, "web");
        if (existsSync5(join8(webDir, "index.html"))) return webDir;
      }
    } catch {
    }
  }
  return join8(packageRoot, "dist");
}
var DEFAULT_LIVE_PORT = 19900;
var DEFAULT_DEMO_PORT = 19700;
var CLI_TEXT = {
  en: {
    portRange: (label) => `${label} must be a port number from 1 to 65535`,
    unknownArg: (arg) => `Unknown argument: ${arg}`,
    error: (message) => `Error: ${message}
Run --help for usage.
`,
    help: (version) => `Orca Bot Chat (unofficial) v${version}
Starts this unofficial web UI for chatting with your Orca bots in one command.

Usage:
  node orca-bot-chat [--demo] [--port <port>]
  node orca-bot-chat pair

Get started:
  git clone --depth 1 https://github.com/mibuki-dev/orca-bot-chat
  node orca-bot-chat --demo

Connect to your Orca (Orca must be running):
  node orca-bot-chat pair

Options:
  --demo         Start the demo with 3 sample bots and try every screen without Orca
                 (also enabled by ORCA_BOT_CHAT_DEMO=1)
  --port <port>  Port to listen on (live default: ${DEFAULT_LIVE_PORT}, demo default: ${DEFAULT_DEMO_PORT})
  -h, --help     Show this help
  -v, --version  Show the version

First run:
  - Finds your Orca config automatically (such as ~/.config/orca)
  - Creates a Web Push VAPID key in ~/.config/orca-bot-chat/push-vapid.json if it is missing
  - Prints an example command to expose it with Tailscale Serve:

    tailscale serve --bg --https=9900 http://127.0.0.1:19900

  - Listens on 127.0.0.1 (localhost) only
`,
    tailscaleUnavailable: (detail) => `Could not read Tailscale status (${detail}). Starting on localhost (127.0.0.1) only. To use it through Tailscale, start tailscale and run again.
`,
    distMissing: (distDir) => `dist/index.html not found: ${distDir}`,
    distNotBuilt: "The built dist/ is missing. Run npm install && npm run build.",
    buildingDist: "Building dist/...\n",
    buildFailed: "Build failed. Check the output of npm run build.",
    loopbackOnly: "Bind to 127.0.0.1 or ::1 (loopback) only.\n",
    portInUse: (port) => `Port ${port} is in use. Choose another port with --port.`,
    serverStartFailed: (detail) => `Could not start the server: ${detail}`,
    demoBanner: (version, url) => [
      `Orca Bot Chat demo (in memory) v${version}`,
      `  Open: ${url}`,
      "  Try Needs You, Chats, Usage and Settings with 3 sample bots: Atlas, Nova, Scout.",
      "  Does not connect to Orca or write to disk. Press Ctrl+C to stop.",
      ""
    ].join("\n"),
    configFound: (where) => `  Orca config: ${where} (found)`,
    liveUnpairedBanner: ({ version, url }) => [
      `Orca Bot Chat (unofficial) v${version}`,
      `  Open: ${url}`,
      "  Not connected to Orca yet. In another terminal, run:",
      "    node orca-bot-chat pair",
      "  Then reload this page.",
      "  Press Ctrl+C to stop.",
      ""
    ].join("\n"),
    pairSuccess: "Connected to Orca. Start or reload Orca Bot Chat.\n",
    pairError: (reason) => reason === "orca-missing" ? "'orca' command not found. Install Orca, open it, then run this command again.\n" : reason === "orca-not-running" ? "Orca is not running. Open Orca, then run this command again.\n" : reason === "invalid" ? "Could not read the pairing Orca returned. Update Orca, then try again.\n" : "Could not get a pairing from Orca. Open Orca, then run this command again.\n",
    vapidStatus: (file, status) => `  Web Push key: ${file} (${status})`,
    vapidCreated: "created",
    vapidExisting: "using existing",
    liveBanner: ({ version, url, configLine, vapidLine, port }) => [
      `Orca Bot Chat (unofficial) v${version}`,
      `  Open: ${url}`,
      configLine,
      vapidLine,
      "  To open it from outside with Tailscale Serve:",
      `    tailscale serve --bg --https=9900 http://127.0.0.1:${port}`,
      "  Press Ctrl+C to stop.",
      ""
    ].join("\n")
  }
};
function nonEmptyEnv(env, key) {
  return typeof env?.[key] === "string" ? env[key].trim() : "";
}
function parsePortNumber(raw, label, text) {
  if (raw === void 0 || raw === "" || !/^\d+$/.test(raw)) {
    throw new Error(text.portRange(label));
  }
  const port = Number.parseInt(raw, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(text.portRange(label));
  }
  return port;
}
function parseCliArgs(argv, env = process.env) {
  const text = CLI_TEXT.en;
  let demo = nonEmptyEnv(env, "ORCA_BOT_CHAT_DEMO") === "1";
  let portOverride = null;
  let help = false;
  let version = false;
  let pair = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      help = true;
      continue;
    }
    if (arg === "--version" || arg === "-v") {
      version = true;
      continue;
    }
    if (arg === "pair") {
      pair = true;
      continue;
    }
    if (arg === "--demo") {
      demo = true;
      continue;
    }
    if (arg === "--port" || arg.startsWith("--port=")) {
      const raw = arg === "--port" ? argv[++index] : arg.slice("--port=".length);
      portOverride = parsePortNumber(raw, "--port", text);
      continue;
    }
    throw new Error(text.unknownArg(arg));
  }
  const envPortRaw = nonEmptyEnv(env, "ORCA_BOT_CHAT_PORT");
  const envPort = !help && !version && portOverride === null && envPortRaw ? parsePortNumber(envPortRaw, "ORCA_BOT_CHAT_PORT", text) : null;
  return {
    help,
    version,
    demo,
    pair,
    port: portOverride ?? envPort ?? (demo ? DEFAULT_DEMO_PORT : DEFAULT_LIVE_PORT)
  };
}
function readVersion(packageRoot) {
  try {
    return String(JSON.parse(readFileSync4(join8(packageRoot, "package.json"), "utf8")).version ?? "0.0.0");
  } catch {
    return "0.0.0";
  }
}
function helpText(version, text) {
  return text.help(version);
}
function detectOrcaConfig({
  home = homedir8(),
  platform = process.platform,
  env = process.env
} = {}) {
  const configDirs = platform === "darwin" ? [join8(home, "Library", "Application Support", "orca"), join8(home, ".config", "orca")] : [join8(home, ".config", "orca")];
  const configDir = configDirs.find((dir) => existsSync5(dir)) ?? null;
  const firstExisting = (paths) => paths.find((path) => existsSync5(path)) ?? null;
  const envEnvironments = nonEmptyEnv(env, "ORCA_BOT_CHAT_ENVIRONMENTS");
  const environmentCandidates = configDirs.map((dir) => join8(dir, "orca-environments.json"));
  const environmentsFoundPath = firstExisting(environmentCandidates);
  const environmentsFile = envEnvironments || environmentsFoundPath || environmentCandidates[0];
  const environmentsFound = envEnvironments ? existsSync5(envEnvironments) : Boolean(environmentsFoundPath);
  const envSqlite = nonEmptyEnv(env, "ORCA_BOT_CHAT_SQLITE");
  const sqliteFoundPath = firstExisting(configDirs.map((dir) => join8(dir, "bot-items.sqlite")));
  const sqlitePath = envSqlite || sqliteFoundPath || null;
  const envState = nonEmptyEnv(env, "ORCA_BOT_CHAT_STATE");
  const stateDir = envState || join8(home, ".local", "state", "orca-bot-chat");
  const envPairing = nonEmptyEnv(env, "ORCA_BOT_CHAT_PAIRING");
  const pairingFile = envPairing || join8(stateDir, "pairing.json");
  const pairingFound = envPairing ? existsSync5(envPairing) : existsSync5(pairingFile);
  const accessConfigFile = resolveAccessConfigPath({ home, env });
  const vapidKeyFile = join8(home, ".config", "orca-bot-chat", "push-vapid.json");
  return {
    found: Boolean(configDir || environmentsFound || sqlitePath || pairingFound),
    configDir,
    environmentsFile,
    environmentsFound,
    sqlitePath,
    pairingFile,
    pairingFound,
    stateDir,
    accessConfigFile,
    vapidKeyFile
  };
}
function readValidVapidFile(file) {
  if (!file || !existsSync5(file)) return null;
  try {
    const saved = JSON.parse(readFileSync4(file, "utf8"));
    if (typeof saved?.privateKey === "string" && saved.privateKey) {
      loadVapidKeyPair(saved.privateKey);
      return saved;
    }
  } catch {
    return null;
  }
  return null;
}
function writePrivateJsonFile(file, value) {
  const configDir = dirname4(file);
  mkdirSync2(configDir, { recursive: true, mode: 448 });
  chmodSync2(configDir, 448);
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync2(tmp, JSON.stringify(value, null, 2), { mode: 384 });
  chmodSync2(tmp, 384);
  renameSync2(tmp, file);
}
function runPair({ home, platform, env, stdout, stderr, text, orcaSpawn }) {
  try {
    const offer = requestPairingOffer({ env, spawn: orcaSpawn });
    const config = detectOrcaConfig({ home, platform, env });
    writePrivateJsonFile(config.pairingFile, offer);
    stdout.write(text.pairSuccess);
    return { code: 0, pairingFile: config.pairingFile };
  } catch (error) {
    const reason = typeof error?.reason === "string" ? error.reason : "failed";
    stderr.write(text.pairError(reason));
    return { code: 1 };
  }
}
function ensureVapidKey(configDir) {
  const file = join8(configDir, "push-vapid.json");
  if (readValidVapidFile(file)) return { file, created: false };
  const pair = generateVapidKeyPair();
  writePrivateJsonFile(file, { privateKey: pair.pem });
  return { file, created: true };
}
function listenOnce(server, port, host) {
  const { promise, resolve: resolve2, reject } = Promise.withResolvers();
  const onError = (error) => {
    server.off("listening", onListening);
    reject(error);
  };
  const onListening = () => {
    server.off("error", onError);
    resolve2();
  };
  server.once("error", onError);
  server.once("listening", onListening);
  server.listen(port, host);
  return promise;
}
function startPushScan(server, env = process.env) {
  if (typeof server?.scanPushOnce !== "function") return null;
  const scan = () => {
    try {
      void Promise.resolve(server.scanPushOnce()).catch(() => {
      });
    } catch {
    }
  };
  scan();
  const intervalMs = Number.parseInt(nonEmptyEnv(env, "ORCA_BOT_CHAT_PUSH_INTERVAL_MS") || "15000", 10);
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return null;
  const timer = setInterval(scan, intervalMs);
  timer.unref?.();
  return timer;
}
function resolveOwnerLogin(env, stderr, text) {
  try {
    return ownerLoginFromTailscale(env);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    stderr.write(text.tailscaleUnavailable(detail));
    return null;
  }
}
function ensureDist({ packageRoot, distDir, explicitDist, stdout, text }) {
  const indexFile = join8(distDir, "index.html");
  if (existsSync5(indexFile)) return { ok: true };
  if (explicitDist) {
    return { ok: false, error: text.distMissing(distDir) };
  }
  if (!existsSync5(join8(packageRoot, "src")) || !existsSync5(join8(packageRoot, "node_modules"))) {
    return { ok: false, error: text.distNotBuilt };
  }
  stdout.write(text.buildingDist);
  const built = spawnSync2("npm", ["run", "build"], { cwd: packageRoot, stdio: "inherit" });
  if (built.status !== 0 || !existsSync5(indexFile)) {
    return { ok: false, error: text.buildFailed };
  }
  return { ok: true };
}
async function startCli(argv, options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const home = options.home ?? homedir8();
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const packageRoot = options.packageRoot ?? PACKAGE_ROOT;
  const version = readVersion(packageRoot);
  const text = CLI_TEXT.en;
  let args;
  try {
    args = parseCliArgs(argv, env);
  } catch (error) {
    stderr.write(text.error(error instanceof Error ? error.message : String(error)));
    return { code: 2 };
  }
  if (args.help) {
    stdout.write(helpText(version, text));
    return { code: 0 };
  }
  if (args.version) {
    stdout.write(`${version}
`);
    return { code: 0 };
  }
  if (args.pair) {
    return runPair({ home, platform, env, stdout, stderr, text, orcaSpawn: options.orcaSpawn });
  }
  const host = (nonEmptyEnv(env, "ORCA_BOT_CHAT_HOST") || "127.0.0.1").trim();
  if (host !== "127.0.0.1" && host !== "::1") {
    stderr.write(text.loopbackOnly);
    return { code: 1 };
  }
  const explicitDist = options.distDir || nonEmptyEnv(env, "ORCA_BOT_CHAT_DIST") || "";
  const distDir = explicitDist || resolveDefaultDistDir(packageRoot);
  const dist = ensureDist({ packageRoot, distDir, explicitDist, stdout, text });
  if (!dist.ok) {
    stderr.write(`${dist.error}
`);
    return { code: 1 };
  }
  const bindHost = host === "::1" ? "[::1]" : host;
  const url = `http://${bindHost}:${args.port}/`;
  const publicOrigin = (nonEmptyEnv(env, "ORCA_BOT_CHAT_PUBLIC_ORIGIN") || `http://${bindHost}:${args.port}`).replace(/\/+$/, "");
  if (args.demo) {
    const server2 = createInboxHttpServer({
      distDir,
      stateDir: join8(home, ".local", "state", "orca-bot-chat"),
      publicOrigin,
      checkAccess: createAccessGate({
        ownerLogin: null,
        accessConfigFile: join8(home, ".config", "orca-bot-chat", "access.json")
      }),
      rpcClient: createDemoRpcClient(),
      usageCollector: createDemoUsageCollector(),
      pushCoordinator: createDemoPushCoordinator(),
      deferredStore: createDemoDeferredStore(),
      demo: true
    });
    try {
      await listenOnce(server2, args.port, host);
    } catch (error) {
      const message = error?.code === "EADDRINUSE" ? text.portInUse(args.port) : text.serverStartFailed(error instanceof Error ? error.message : String(error));
      stderr.write(`${message}
`);
      return { code: 1 };
    }
    stdout.write(text.demoBanner(version, url));
    return { code: 0, server: server2, url };
  }
  const config = detectOrcaConfig({ home, platform, env });
  const vapid = ensureVapidKey(join8(home, ".config", "orca-bot-chat"));
  const checkAccess = createAccessGate({
    ownerLogin: resolveOwnerLogin(env, stderr, text),
    accessConfigFile: config.accessConfigFile
  });
  const rpcClient = new OrcaMultiHostClient({
    pairingFilePath: config.pairingFile,
    environmentsFilePath: config.environmentsFile
  });
  const needsPairing = rpcClient.needsPairing();
  const server = createInboxHttpServer({
    distDir,
    stateDir: config.stateDir,
    publicOrigin,
    checkAccess,
    rpcClient,
    sqlitePath: config.sqlitePath || void 0,
    expectedUserVersion: 8,
    vapidKeyFile: vapid.file
  });
  try {
    await listenOnce(server, args.port, host);
  } catch (error) {
    const message = error?.code === "EADDRINUSE" ? text.portInUse(args.port) : text.serverStartFailed(error instanceof Error ? error.message : String(error));
    stderr.write(`${message}
`);
    return { code: 1 };
  }
  startPushScan(server, env);
  const vapidStatus = vapid.created ? text.vapidCreated : text.vapidExisting;
  if (needsPairing) {
    stdout.write(text.liveUnpairedBanner({ version, url }));
    return { code: 0, server, url, config, vapid };
  }
  stdout.write(
    text.liveBanner({
      version,
      url,
      configLine: text.configFound(config.configDir || config.environmentsFile),
      vapidLine: text.vapidStatus(vapid.file, vapidStatus),
      port: args.port
    })
  );
  return { code: 0, server, url, config, vapid };
}

// bin/orca-bot-chat.mjs
var result = await startCli(process.argv.slice(2));
if (result.code !== 0) {
  process.exitCode = result.code;
}
if (result.server) {
  const shutdown = () => {
    result.server.close(() => process.exit(0));
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
