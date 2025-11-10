const express = require('express');
const http = require('http');
const path = require('path');
const { setupRooms } = require('./rooms');


const app = express();
const server = http.createServer(app);
const io = require('socket.io')(server);


// serve client static
app.use(express.static(path.join(__dirname, '..', 'client')));


// setup rooms + socket handlers
setupRooms(io);


const PORT = process.env.PORT || 3000;
server.listen(PORT, ()=> console.log('Server listening on', PORT));