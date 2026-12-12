exports.totals = orders => {
  const rows = [];
  for (const o of orders) {
    if (o.cancelled) continue;
    if (o.kind === 'poster') {
      if (o.count <= 0) throw new RangeError(o.id);
      rows.push([o.id, Math.round(o.count * 125 * (o.member ? 0.9 : 1))]);
    } else if (o.kind === 'card') {
      if (o.count <= 0) throw new RangeError(o.id);
      rows.push([o.id, Math.round(o.count * 33 * (o.member ? 0.9 : 1))]);
    }
  }
  return rows;
};
