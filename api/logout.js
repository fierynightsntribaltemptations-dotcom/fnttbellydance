module.exports = (req, res) => {
  res.statusCode = 302;
  res.setHeader('Set-Cookie', 'fd_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
  res.setHeader('Location', '/fire-deck-login.html?out=1');
  res.end();
};
