// websocket client wrapper
const WS = (function(){
let socket = null;
function connect(){
socket = io();
return socket;
}
return { connect };
})();