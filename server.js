import express from "express";

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/api/v1/hello',(req,res) =>{
    res.send("Hello World");
})

app.get('/api/v1/hell02',(req,res) =>{
    res.status(202).json({
        message: "Hello World"
    })
})

app.post('/api/v1/hello',(req,res) =>{})

app.listen(3000,() =>{
    console.log("Server is running on port 3000");
});


