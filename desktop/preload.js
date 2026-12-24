// Ponte segura entre a tela (app web) e o Electron: impressão, PDF e o arquivo de produtos.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  imprimir: (html, tamanho) => ipcRenderer.invoke('imprimir', html, tamanho),
  salvarJson: (nome, texto) => ipcRenderer.invoke('salvar-json', nome, texto),
  salvarPdf: (html, titulo, tamanho) => ipcRenderer.invoke('salvar-pdf', html, titulo, tamanho),
});
