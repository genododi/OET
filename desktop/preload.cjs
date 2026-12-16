const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('oetDesktop', {
  info: () => ipcRenderer.invoke('desktop:info'),
  createProfile: name => ipcRenderer.invoke('desktop:create-profile', name),
  switchProfile: id => ipcRenderer.invoke('desktop:switch-profile', id),
  renameProfile: name => ipcRenderer.invoke('desktop:rename-profile', name),
  backup: data => ipcRenderer.invoke('desktop:backup', data),
  restore: () => ipcRenderer.invoke('desktop:restore'),
  saveProgress: data => ipcRenderer.invoke('desktop:save-progress', data),
  recoverProgress: all => ipcRenderer.invoke('desktop:recover-progress', all === true),
  progressStatus: () => ipcRenderer.invoke('desktop:progress-status'),
  aiStatus: () => ipcRenderer.invoke('desktop:ai-status'),
  usmleLibrary: () => ipcRenderer.invoke('desktop:usmle-library'),
  usmleStatus: () => ipcRenderer.invoke('desktop:usmle-status'),
  importUsmleFolder: () => ipcRenderer.invoke('desktop:usmle-import'),
  openOriginal: file => ipcRenderer.invoke('desktop:open-original', file),
  checkUpdates: () => ipcRenderer.invoke('desktop:check-updates'),
  onUpdateStatus: callback => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('desktop:update-status', listener);
    return () => ipcRenderer.removeListener('desktop:update-status', listener);
  },
});
