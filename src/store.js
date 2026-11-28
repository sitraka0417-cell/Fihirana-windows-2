'use strict';
// Stockage des données de l'utilisateur (JSON dans AppData) : favoris, hira modifiés, tetikasa, réglages...
const fs = require('fs');
const path = require('path');

let file = null;
let data = {};
let lastBackup = 0;

function init(dir) {
  fs.mkdirSync(dir, { recursive: true });
  file = path.join(dir, 'userdata.json');
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    try {
      data = JSON.parse(fs.readFileSync(file + '.bak', 'utf8'));
    } catch (e2) {
      data = {};
    }
  }
  return data;
}

function load() {
  return data;
}

function save(obj) {
  if (!obj || typeof obj !== 'object') return false;
  data = obj;
  try {
    const now = Date.now();
    if (fs.existsSync(file) && now - lastBackup > 60000) {
      fs.copyFileSync(file, file + '.bak');
      lastBackup = now;
    }
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj));
    fs.renameSync(tmp, file);
    return true;
  } catch (e) {
    console.error('store.save', e);
    return false;
  }
}

module.exports = { init, load, save };
