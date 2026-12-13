"use strict";

// Host-created environment copies lose their object identity in credential
// filtering. Carry only an unchanged, unambiguous PATH across those copies.
const inherited = new WeakMap();

function searchPath(env) {
  const keys = Object.keys(env).filter((key) => key.toUpperCase() === "PATH");
  return keys.length === 1 ? env[keys[0]] : undefined;
}

function hasInheritedWindowsPath(env) {
  return (
    env == null ||
    env === process.env ||
    (inherited.has(env) && inherited.get(env) === searchPath(env))
  );
}

function carryInheritedWindowsPath(source, target) {
  if (
    process.platform === "win32" &&
    target &&
    hasInheritedWindowsPath(source)
  ) {
    const value = searchPath(source ?? process.env);
    if (typeof value === "string" && searchPath(target) === value)
      inherited.set(target, value);
  }
  return target;
}

module.exports = { carryInheritedWindowsPath, hasInheritedWindowsPath };
