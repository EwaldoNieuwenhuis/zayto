const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Ensure .db (for surayt.db), .mp3, .ttf, and .wasm are recognized as bundle assets
config.resolver.assetExts.push("db", "mp3", "ttf", "wasm");

module.exports = config;
