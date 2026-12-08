/* Compatibilidade com páginas antigas: o atalho e o histórico foram removidos. */
try{localStorage.removeItem('prisma_last_game');localStorage.removeItem('prisma_history');}catch{}
document.querySelectorAll('.pj-last,.pj-history').forEach(node=>node.remove());
