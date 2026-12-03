window.prismaRoomReturn = function (prefix) {
  const key = 'prisma_return_' + prefix;
  return {
    save(room) {
      if (!room?.code || room.guest || room.host === false || room.position || room.checkpoint) return;
      try { localStorage.setItem(key, JSON.stringify({room, until: Date.now() + 30 * 60 * 1000})); } catch {}
    },
    read(invite) {
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (saved?.until > Date.now() && (!invite || saved.room.code === invite)) return saved.room;
      } catch {}
      return null;
    },
    clear() {
      try { localStorage.removeItem(key); } catch {}
    }
  };
};

window.prismaHostRoom = function (prefix) {
  const key = 'prisma_host_room_' + prefix;
  return {
    save(room) {
      try { sessionStorage.setItem(key, JSON.stringify(room)); } catch {}
    },
    read(hash) {
      try {
        const room = JSON.parse(sessionStorage.getItem(key));
        const valid = new RegExp('^' + prefix + '-[a-z0-9]{1,7}$');
        if (room && room.code === hash && valid.test(hash) && typeof room.name === 'string') return room;
      } catch {}
      return null;
    },
    clear() {
      try { sessionStorage.removeItem(key); } catch {}
    }
  };
};
