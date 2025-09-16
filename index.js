const express = require('express')
const app = express()
const cors = require('cors')
require('dotenv').config()
const moment = require('moment');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
mongoose.connect(process.env.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
const { Schema } = mongoose;

app.use(cors())
app.use(express.static('public'))
app.get('/', (req, res) => {
  res.sendFile(__dirname + '/views/index.html')
});
app.use(bodyParser.urlencoded({extended: false})); // Middleware to parse the urlencoded data
app.use((req, res, next) => { // Middleware to log the request method, path, and IP address
  console.log(req.method + " " + req.path + " - " + req.ip);
  next();
});

let User;
const userSchema = new Schema({
  username: String,
  count: Number,
  log: Array
});
User = mongoose.model('User', userSchema);

function validateData(data) {
  if (!data.username) {
    return { status: 'error', error_msg: 'Username is required' };
  }
  if (!data.description) {
    return { status: 'error', error_msg: 'Description is required' };
  }
  if (!data.duration || isNaN(data.duration)) {
    return { status: 'error', error_msg: 'Duration is required and must be a number' };
  }
  
  return {status: 'success'};
}

//Create a new user
app.post('/api/users', (req, res) => {
  const username = req.body.username;

  //Validate the username
  if(!username || username.trim() === '') {
    return res.json({ status: 'error', error_msg: 'Username is required' });
  }
  if(username.length < 5 || username.length > 30) {
    return res.json({ status: 'error', error_msg: 'Username must be between 5 and 30 characters' });
  }

  //Check if the username already exists
  User.findOne({ username }, (err, data) => {
    console.log('user data', data);
    if(err) {
      return res.json({ status: 'error', error_msg: 'Error fetching user' });
    }
    if(data) {
      return res.json({ status: 'error', error_msg: 'Username already exists' });
    }

    //Create new user
    const user = new User({ username });
    user.save((err, data) => {
      if (err) {
        res.json({ status: 'error', error_msg: 'Error saving user' });
      } else {
        res.json({ username: data.username, _id: data._id });
      }
    });
  });
});

//List all users
app.get('/api/users', (req, res) => {
  User.find({}, (err, data) => {
    if (err) {
      console.error(err);
      res.status(500).send('Error fetching users');
    } else {
      res.json(data);
    }
  });
});

//Add exercises to user log
app.post('/api/users/:_id/exercises', async (req, res) => {
  const user_id = req.params._id;
  const user_data = await User.findById(user_id);
  let post_data = {
    username: user_data.username,
    description: req.body.description,
    duration: req.body.duration,
    date: req.body.date && moment(req.body.date, 'YYYY-MM-DD', true).isValid() ? moment(req.body.date).format('YYYY-MM-DD') : moment().format('YYYY-MM-DD')
  }

  //Check if the user exists
  if (!user_data) {
    return res.json({ status: 'error', error_msg: 'User not found' });
  }

  //Validate the data
  const validation = validateData(post_data);
  if (validation.status === 'error') {
    return res.json({ status: 'error', error_msg: validation.error_msg });
  }

  //Delete the username from the data, convert the duration to a float, and add to the log
  delete post_data.username;
  post_data.duration = parseFloat(post_data.duration);
  user_data.log.push(post_data);

  //Save the user
  user_data.save((err, data) => {
    console.log('user data', data);
    if (err) {
      res.json({ status: 'error', error_msg: 'Error saving user' });
    } else {
      res.json({ 
        _id: data._id, 
        username: data.username, 
        description: post_data.description, 
        duration: post_data.duration, 
        date: post_data.date
      });
    }
  });
});

//Get user's exercise log
app.get('/api/users/:_id/logs', async (req, res) => {
  const user_id = req.params._id;
  let user_data = await User.findById(user_id);
  let log = user_data.log;
  const from = req.query.from ?? null;
  const to = req.query.to ?? null;
  const limit = req.query.limit ?? null;

  if(from) {
    if(moment(from, 'YYYY-MM-DD', true).isValid()) {
      log = log.filter(log => log.date >= from);
    }else{
      return res.json({ status: 'error', error_msg: 'Invalid from date' });
    }
  }

  if(to) {
    if(moment(to, 'YYYY-MM-DD', true).isValid()) {
      log = log.filter(log => log.date <= to);
    }else{
      return res.json({ status: 'error', error_msg: 'Invalid to date' });
    }
  }

  if(limit) {
    if(!isNaN(limit)) {
      log = log.slice(0, limit);
    }else{
      return res.json({ status: 'error', error_msg: 'Invalid limit' });
    }
  }
  
  user_data.count = log.length;
  user_data.log = log.map(log => ({
    ...log,
    date: new Date(log.date).toDateString()
  }));
  res.json(user_data);
});


// Handle all other routes with 404 Not Found
app.use(function (req, res) {
  res.status(404).sendFile(__dirname + '/views/404.html');
});

const listener = app.listen(process.env.PORT || 3000, () => {
  console.log('Your app is listening on port ' + listener.address().port)
})
