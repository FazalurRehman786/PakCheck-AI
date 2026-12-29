import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
export function createDatabase(){
 const d=new DatabaseSync(':memory:');
 d.exec('PRAGMA foreign_keys=ON;');
 for(const name of readdirSync('drizzle').sort())d.exec(readFileSync('drizzle/'+name,'utf8'));
 return {
  prepare(query) {
   const p=d.prepare(query);
   return {async first(){return p.get()||null},bind(...params){
    return {async first(){return p.get(...params)||null},async all(){return {results:p.all(...params)}},async run(){return {meta:p.run(...params)}}};
   }}
  },async batch(list){return Promise.all(list.map(x=>x.run()))}
 };
}
