const assert = require('node:assert/strict');
const {handler} = require('./index');
async function demo() {
  assert.equal(process.env.DB_NAME, 'user_service_test');
  const email = 'asha' + Date.now() + '@example.com';
  async function call(method, path, expected, data) {
    const url = new URL(path,'http://localhost');
    const res = await handler({rawPath:url.pathname,requestContext:{http:{method}},
      queryStringParameters:Object.fromEntries(url.searchParams),body:JSON.stringify(data)});
    console.log(JSON.stringify({method,path,data,status:res.statusCode,response:JSON.parse(res.body)}));
    assert.equal(res.statusCode,expected);
    return JSON.parse(res.body);
  }
  const body = {name:'Asha',email};
  const user = await call('POST','/users',201,body);
  assert.equal(user.status,'active');
  const path = '/users/'+user._id;
  await call('POST','/users',409,{...body,email:email.toUpperCase()});
  await call('GET','/users',200);
  await call('GET','/users?status=active&limit=5&skip=0',200);
  assert.equal((await call('GET',path,200)).email,email);
  const updated = await call('PUT',path,200,{status:'inactive'});
  assert.equal(updated.status,'inactive');
  assert.equal(updated.name,'Asha');
  await call('GET','/users?status=inactive',200);
  await call('PUT',path,400,{status:'paused'});
  await call('GET','/users/abc',400);
  await call('DELETE',path,200);
  await call('GET',path,404);
  await call('DELETE',path,404);
  await call('POST','/users',400,{name:'Asha'});
  await call('GET','/users?limit=0',400);
  await call('PUT',path,400,{email:'bad'});
  await call('PUT',path,400,{_id:'bad'});
}
demo().then(()=>process.exit(0)).catch(err=>{console.error(err);process.exit(1)});
