exports.createSearch = (load, show, fail) => async query => {
  try { show(await load(query)); }
  catch (error) { fail(error); }
};
