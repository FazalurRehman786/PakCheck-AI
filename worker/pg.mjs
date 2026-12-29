// Keep the checker's parameterized queries portable between SQLite fixtures and Postgres.
const numbers=new Set('created paid_until cancel_end refresh_seq applied_seq operation_end checkout_end issued claimed valid_until gift_end revoked uses started expires total done finished active unused redeemed members until_ms'.split(' '));
function normalize(row){
 const copy={...row};
 for(const k in copy)if(numbers.has(k)&&typeof copy[k]==='string')copy[k]=Number(copy[k]);
 return copy;
}
export function database(pool){
 function statement(query,values=[]){
  let i=0;
  let sql=query.replace(/\?/g,()=>'$'+(++i));
  if(sql.startsWith('INSERT OR IGNORE INTO '))sql=sql.replace('INSERT OR IGNORE INTO ','INSERT INTO ')+' ON CONFLICT DO NOTHING';
  sql=sql.replaceAll('WHEN until_ms<=','WHEN pc_limit.until_ms<=').replaceAll('ELSE uses+1','ELSE pc_limit.uses+1').replaceAll('ELSE until_ms END','ELSE pc_limit.until_ms END').replace('uses=uses+excluded.uses','uses=pc_limit.uses+excluded.uses');
  const args=values.map(x=>x instanceof ArrayBuffer?Buffer.from(x):x);
  const exec=(connection=pool)=>connection.query(sql,args);
  return {bind:(...v)=>statement(query,v),async first(){const r=await exec();return r.rows.length?normalize(r.rows[0]):null},
   async all(){return {results:(await exec()).rows.map(normalize)}},
   async run(connection){const r=await exec(connection);return {meta:{changes:r.rowCount??r.affectedRows??0}}}};
 }
 return {prepare:statement,async batch(list){
  const c=await pool.connect();
  try{await c.query('BEGIN');const out=[];for(const q of list)out.push(await q.run(c));await c.query('COMMIT');return out}
  catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }};
}
