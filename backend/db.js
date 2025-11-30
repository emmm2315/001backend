const mysql = require('mysql2');

// 创建数据库连接池
const pool = mysql.createPool({
  host: 'localhost',
  user: 'root',       // 你的数据库用户名
  password: 'Zqx20070822!', // 你的数据库密码
  database: 'team_assessment',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// 将 pool.query 转换为 Promise 模式，方便使用 async/await
const promisePool = pool.promise();

module.exports = promisePool;