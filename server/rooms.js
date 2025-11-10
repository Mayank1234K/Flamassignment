const { DrawingState } = require('./drawing-state');

function setupRooms(io){
  const rooms = new Map();

  io.on('connection', (socket)=>{
    // allow client to request a room via query param: io('/?room=myroom')
    const roomId = socket.handshake.query.room || 'main';

    if(!rooms.has(roomId)){
      rooms.set(roomId, new DrawingState(roomId));
      console.log(`Created room: ${roomId}`);
    }
    const state = rooms.get(roomId);

    // register user with simple metadata
    const user = {
      id: socket.id,
      name: socket.handshake.query.name || ('User_' + socket.id.slice(0,4)),
      color: state.assignColor(socket.id)
    };
    state.addUser(user);

    // join socket.io room
    socket.join(roomId);

    // send initial state (history + users + next sequence)
    try {
      socket.emit('init', { history: state.getHistory(), users: state.getUsers(), nextSeq: state.nextSeq });
    } catch (err) {
      console.error('Error emitting init:', err);
    }

    // broadcast new user list to room
    io.to(roomId).emit('user_join', state.getUsers());

    // handle cursor updates (throttled on client)
    socket.on('cursor', (c)=>{
      c.id = socket.id; c.name = user.name; c.color = user.color;
      socket.to(roomId).emit('cursor', c);
    });

    // stroke lifecycle: start/update/end
    // stroke payloads are expected in client coordinates (not normalized) in this prototype
    socket.on('stroke_start', ({op, canvasSize})=>{
      try {
        // attach canonical metadata
        op.clientId = socket.id;
        op.room = roomId;
        op.seq = state.nextSeq++;
        // we do not persist partial strokes until stroke_end; but broadcast start for live preview
        socket.to(roomId).emit('stroke_broadcast_partial', {id: op.id, type:'stroke_start', stroke: op});
      } catch (err) {
        console.error('stroke_start error:', err);
      }
    });

    socket.on('stroke_update', (data)=>{
      try {
        // broadcast partial points to others for live drawing
        socket.to(roomId).emit('stroke_broadcast_partial', {id: data.opId, type:'stroke_update', stroke: {points: data.points}});
      } catch (err) {
        console.error('stroke_update error:', err);
      }
    });

    socket.on('stroke_end', ({op})=>{
      try {
        // finalize op, normalize and persist
        op.clientId = socket.id;
        op.seq = state.nextSeq++;
        const opRecord = { id: op.id, type: 'stroke', stroke: op, seq: op.seq };
        state.pushOp(opRecord);
        // broadcast the canonical op to everyone (including originator)
        io.to(roomId).emit('stroke_broadcast', opRecord);
      } catch (err) {
        console.error('stroke_end error:', err);
      }
    });

    socket.on('undo', ({opId})=>{
      try {
        const removed = state.removeOp(opId);
        if(removed){
          // broadcast the undo to everyone so they remove that op from their history
          io.to(roomId).emit('undo', {opId});
        } else {
          // optionally notify originator that undo failed
          socket.emit('undo_failed', {opId, reason: 'not found'});
        }
      } catch (err) {
        console.error('undo error:', err);
      }
    });

    socket.on('redo', ({opId})=>{
      try {
        const opPresent = state.getOpById(opId);
        if(opPresent){
          // if the op is already present do nothing
          socket.emit('redo_failed', {opId, reason: 'already present'});
        } else if(state.recentlyRemoved[opId]){
          // re-insert op from tombstone store
          const opRec = state.recentlyRemoved[opId];
          state.reinsertOp(opRec);
          io.to(roomId).emit('redo', {op: opRec});
        } else {
          socket.emit('redo_failed', {opId, reason: 'not available for redo'});
        }
      } catch (err) {
        console.error('redo error:', err);
      }
    });

    socket.on('get_history', ()=>{
      try {
        socket.emit('history', state.getHistory());
      } catch (err) {
        console.error('get_history error:', err);
      }
    });

    socket.on('disconnect', ()=>{
      try {
        state.removeUser(socket.id);
        io.to(roomId).emit('user_join', state.getUsers());
        // cleanup empty rooms after a timeout to avoid leaks
        if(state.getUsers().length === 0){
          setTimeout(()=>{
            const st = rooms.get(roomId);
            if(st && st.getUsers().length === 0){
              rooms.delete(roomId);
              console.log(`Deleted empty room: ${roomId}`);
            }
          }, 60_000);
        }
      } catch (err) {
        console.error('disconnect error:', err);
      }
    });
  });
}

module.exports = { setupRooms };