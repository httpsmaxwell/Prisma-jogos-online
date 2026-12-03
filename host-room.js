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
