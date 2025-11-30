const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const db = require('./db');
const app = express();
app.use(cors()); 
app.use(express.json()); 

const SECRET_KEY = 'my_secret_key_2025'; 

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; 

  if (!token) return res.sendStatus(401); 

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) return res.sendStatus(403); 
    req.user = user; 
    next();
  });
};


app.post('/register', async (req, res) => {
  const { username, password, email } = req.body;
  try {
    const [result] = await db.query(
      'INSERT INTO user (username, password, email) VALUES (?, ?, ?)',
      [username, password, email]
    );
    res.send({ code: 200, message: '注册成功', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).send({ message: '注册失败，可能是用户名重复' });
  }
});


app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const [rows] = await db.query('SELECT * FROM user WHERE username = ? AND password = ?', [username, password]);
    if (rows.length > 0) {
      const user = rows[0];
      const token = jwt.sign({ id: user.id, username: user.username }, SECRET_KEY, { expiresIn: '24h' });
      res.send({ code: 200, token, message: '登录成功' });
    } else {
      res.status(401).send({ message: '用户名或密码错误' });
    }
  } catch (err) {
    res.status(500).send(err);
  }
});

app.get('/user/info', authenticateToken, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id, username, email FROM user WHERE id = ?', [req.user.id]);
    res.send({ code: 200, data: rows[0] });
  } catch (err) {
    res.status(500).send(err);
  }
});

app.get('/user/group', authenticateToken, async (req, res) => {
  try {
    const sql = `
      SELECT g.*, m.role 
      FROM group_info g 
      JOIN member m ON g.id = m.group_id 
      WHERE m.user_id = ?
    `;
    const [rows] = await db.query(sql, [req.user.id]);
    res.send({ code: 200, data: rows });
  } catch (err) {
    res.status(500).send(err);
  }
});

app.get('/group/list', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM group_info ORDER BY create_at DESC');
    res.send({ code: 200, data: rows });
  } catch (err) {
    res.status(500).send(err);
  }
});

app.post('/group', authenticateToken, async (req, res) => {
  const { name, description } = req.body;
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction(); 
    
    const [groupRes] = await conn.query(
      'INSERT INTO group_info (name, description, founder_id) VALUES (?, ?, ?)',
      [name, description, req.user.id]
    );
    
    await conn.query(
      'INSERT INTO member (user_id, group_id, role) VALUES (?, ?, ?)',
      [req.user.id, groupRes.insertId, 'owner']
    );

    await conn.commit();
    res.send({ code: 200, message: '创建成功' });
  } catch (err) {
    await conn.rollback();
    res.status(500).send(err);
  } finally {
    conn.release();
  }
});


app.get('/group/1', async (req, res) => {
  const { id } = req.query;
  try {
    const [rows] = await db.query('SELECT * FROM group_info WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).send({ message: '群组不存在' });
    res.send({ code: 200, data: rows[0] });
  } catch (err) {
    res.status(500).send(err);
  }
});


app.delete('/group/1', authenticateToken, async (req, res) => {
  const { id } = req.body; 
  try {
    const [g] = await db.query('SELECT founder_id FROM group_info WHERE id = ?', [id]);
    if (g.length === 0 || g[0].founder_id !== req.user.id) {
      return res.status(403).send({ message: '无权限删除' });
    }
    
    await db.query('DELETE FROM group_info WHERE id = ?', [id]);
    res.send({ code: 200, message: '删除成功' });
  } catch (err) {
    res.status(500).send(err);
  }
});


app.post('/member/join/1', authenticateToken, async (req, res) => {
  const { groupId } = req.body;
  try {
    const [check] = await db.query('SELECT * FROM member WHERE user_id = ? AND group_id = ?', [req.user.id, groupId]);
    if (check.length > 0) {
      return res.send({ code: 200, message: '已在群组中' });
    }

    await db.query('INSERT INTO member (user_id, group_id) VALUES (?, ?)', [req.user.id, groupId]);
    res.send({ code: 200, message: '加入成功' });
  } catch (err) {
    res.status(500).send(err);
  }
});

app.delete('/member/leave/1', authenticateToken, async (req, res) => {
  const { groupId } = req.query;
  try {
    await db.query('DELETE FROM member WHERE user_id = ? AND group_id = ?', [req.user.id, groupId]);
    res.send({ code: 200, message: '已退出群组' });
  } catch (err) {
    res.status(500).send(err);
  }
});

app.listen(3000, () => {
  console.log('Server running at http://localhost:3000');
});