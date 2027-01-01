// A única porta entre a tela e o programa.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('caixa', { pedir: (nome, ...args) => ipcRenderer.invoke('caixa', String(nome), args) });
