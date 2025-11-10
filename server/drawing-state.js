class DrawingState{
  constructor(roomId){
    this.roomId = roomId || 'main';
    this.history = []; // canonical list of operation records {id, type, stroke, seq}
    this.users = []; // connected users
    this.nextSeq = 1; // increasing sequence for ordering

    // store recently removed ops to allow redo (simple tombstone map)
    this.recentlyRemoved = {}; // opId -> opRecord

    // simple color palette to assign to users
    this.palette = ['#e6194b','#3cb44b','#ffe119','#4363d8','#f58231','#911eb4','#46f0f0','#f032e6'];
    this.assignedColors = {}; // socketId -> color
  }

  // user management
  addUser(user){
    // avoid duplicates
    if(this.users.find(u=>u.id === user.id)) return;
    this.users.push(user);
    if(user.color) this.assignedColors[user.id] = user.color;
  }
  removeUser(id){
    this.users = this.users.filter(u=>u.id !== id);
    delete this.assignedColors[id];
  }
  getUsers(){ return this.users; }

  // pick color for a user (simple first-unused strategy)
  assignColor(socketId){
    if(this.assignedColors[socketId]) return this.assignedColors[socketId];

    const used = new Set(Object.values(this.assignedColors));
    let pick = null;
    for(const c of this.palette){
      if(!used.has(c)){ pick = c; break; }
    }
    if(!pick){
      // all used, fall back to simple hash -> palette index
      const idx = Math.abs(this._hashCode(socketId)) % this.palette.length;
      pick = this.palette[idx];
    }
    this.assignedColors[socketId] = pick;
    return pick;
  }

  // small stable hash for fallback color selection
  _hashCode(str){
    let h = 0;
    for(let i=0;i<str.length;i++){
      h = ((h<<5)-h) + str.charCodeAt(i);
      h |= 0;
    }
    return h;
  }

  // operation management
  pushOp(opRecord){
    // dedupe by id
    if(this.history.find(o=>o.id === opRecord.id)) return;
    this.history.push(opRecord);
    // ensure sequence monotonicity
    if(opRecord.seq && opRecord.seq >= this.nextSeq) this.nextSeq = opRecord.seq + 1;
    // if we re-added a previously-removed op, clear tombstone
    delete this.recentlyRemoved[opRecord.id];
  }

  removeOp(opId){
    const idx = this.history.findIndex(o=>o.id === opId);
    if(idx === -1) return null;
    const [op] = this.history.splice(idx,1);
    // store in tombstone for potential redo (keep original seq)
    this.recentlyRemoved[opId] = op;
    return op;
  }

  getHistory(){
    // return shallow copy to avoid external mutation
    // Keep history sorted by seq for deterministic replay
    return this.history.slice().sort((a,b)=> (a.seq || 0) - (b.seq || 0));
  }

  getOpById(opId){
    return this.history.find(o=>o.id === opId) || null;
  }

  reinsertOp(opRecord){
    // if op already present, skip
    if(this.getOpById(opRecord.id)) return;
    // place it back into history respecting seq ordering
    this.history.push(opRecord);
    // maintain nextSeq
    if(opRecord.seq && opRecord.seq >= this.nextSeq) this.nextSeq = opRecord.seq + 1;
    // remove from tombstone
    delete this.recentlyRemoved[opRecord.id];
    // keep history ordered by seq for future getHistory calls
    this.history.sort((a,b)=> (a.seq || 0) - (b.seq || 0));
  }
}

module.exports = { DrawingState };