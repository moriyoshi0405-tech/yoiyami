/** 友だちを同じ部屋へ招くリンク。?room= は盤遊びのロビーからの引きつぎとも同じ名前。 */
export function inviteUrl(href, code, local) { const u = new URL(href); u.hash = ''; u.search = ''; u.searchParams.set('room', code); if (local) u.searchParams.set('db', 'local'); return u.toString(); }
