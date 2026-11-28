const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Zorg dat .db (voor surayt.db), .mp3, .ttf en .wasm als bundel-assets worden herkend
config.resolver.assetExts.push("db", "mp3", "ttf", "wasm");

module.exports = config;
