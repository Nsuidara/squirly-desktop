'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
const on = (name) => (fn) => ipcRenderer.on(name, (_e, data) => fn(data));

contextBridge.exposeInMainWorld('api', {
  getState: call('state:get'), onState: on('state'),
  saveTodo: call('todo:save'), toggleTodo: call('todo:toggle'), deleteTodo: call('todo:delete'),
  unpinTodo: call('todo:unpin'), onNote: on('note'), onNoteHover: on('note:hover'), onNotePull: on('note:pull'),
  setSettings: call('settings:set'),
  connectCalendar: call('calendar:connect'), disconnectCalendar: call('calendar:disconnect'), refreshCalendar: call('calendar:refresh'),
  testReminder: call('reminder:test'), answer: call('reminder:answer'), onReminder: on('reminder'),
  testPush: call('push:test'),
  onWork: on('work'), resetWork: call('work:reset'), toggleWork: call('work:toggle'),
  onEntered: on('entered'),
  catchMouse: (v) => ipcRenderer.send('pet:mouse', !!v),
  addTask: () => ipcRenderer.send('pet:add'),
  drag: () => ipcRenderer.send('pet:drag'),
  drop: () => ipcRenderer.send('pet:drop'),
  onGround: on('ground'),
  openMenu: () => ipcRenderer.send('pet:menu'),
  digging: (state) => ipcRenderer.send('pet:digging', state),
  grabbed: () => ipcRenderer.send('pet:grabbed'),
  landed: () => ipcRenderer.send('pet:landed'),
  leftScreen: (dir) => ipcRenderer.send('pet:left', dir),
});
