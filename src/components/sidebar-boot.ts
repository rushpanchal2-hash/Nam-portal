export const SIDEBAR_STORAGE_KEY = "afsl-sidebar";

/** Runs before first paint (inline in <head>) so a collapsed sidebar never flashes open. */
export const SIDEBAR_BOOT_SCRIPT = `try{if(localStorage.getItem("${SIDEBAR_STORAGE_KEY}")==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`;
