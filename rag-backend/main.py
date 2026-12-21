from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str
    description: str | None = None
    price: float
    
items : Item = Item(name="Sample Item", description="This is a sample item.", price=9.99)

@app.get("/")
async def read_root():
    return {"message": "Welcome to the FastAPI application!"}

@app.get("/items")
async def read_item():
    return items

@app.post("/items")
async def create_item(item: Item):
    return {"name": item.name, "description": item.description, "price": item.price}

