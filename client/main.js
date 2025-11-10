const socket = WS.connect();
window.addEventListener('load', ()=>{
const canvas = document.getElementById('canvas');
const cursors = document.getElementById('cursors');
const app = new CollaborativeCanvas(canvas, cursors, socket);


// UI bindings
document.getElementById('color').addEventListener('input', (e)=> app.color = e.target.value);
document.getElementById('size').addEventListener('input', (e)=> app.size = parseInt(e.target.value,10));
document.getElementById('brush').addEventListener('click', ()=> app.tool = 'brush');
document.getElementById('eraser').addEventListener('click', ()=> app.tool = 'eraser');
document.getElementById('undo').addEventListener('click', ()=> app.undo());
document.getElementById('redo').addEventListener('click', ()=> app.redo());
});