// canvas drawing logic & local buffering
const op = this.redoStack.pop();
this.history.push(op);
this.socket.emit('redo', {op: op});
this._renderOp(op);
}


setupSocketHandlers(){
const s = this.socket;


s.on('init', (data)=>{
// get full history from server
this.history = data.history || [];
this.redraw();
document.getElementById('userList').textContent = data.users.map(u=>u.name).join(', ');
});


s.on('user_join', (users)=>{ document.getElementById('userList').textContent = users.map(u=>u.name).join(', '); });


s.on('cursor', (payload)=>{
const id = payload.id;
let el = this.remoteCursors[id];
if(!el){
el = document.createElement('div'); el.className = 'cursor'; el.textContent = payload.name || 'user';
this.cursors.appendChild(el);
this.remoteCursors[id] = el;
}
el.style.left = (payload.x * this.canvas.clientWidth) + 'px';
el.style.top = (payload.y * this.canvas.clientHeight) + 'px';
});


s.on('stroke_broadcast', (op)=>{
// avoid re-applying our own op (server may echo); dedupe by id
if(this.history.find(h=>h.id === op.id)) return;
this._pushHistory(op);
this._renderOp(op);
});


s.on('undo', ({opId})=>{
// remove op with opId from history
const idx = this.history.findIndex(h=>h.id === opId);
if(idx !== -1){
const [op] = this.history.splice(idx,1);
this.redoStack.push(op);
this.redraw();
}
});


s.on('redo', ({op})=>{
if(this.history.find(h=>h.id === op.id)) return;
this.history.push(op);
this._renderOp(op);
});
}
}