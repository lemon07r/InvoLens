from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
import pdfplumber
import base64
import io

app = FastAPI(title="InvoLens PDF Vision Service")

@app.get("/health")
async def health():
    return {"status": "healthy"}

@app.post("/render")
async def render_pages(file: UploadFile = File(...), dpi: int = 150):
    """Render PDF pages to images for vision model."""
    if not file.filename or not file.filename.lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Only PDF files are accepted")
    
    content = await file.read()
    images = []
    
    try:
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            for page in pdf.pages:
                img = page.to_image(resolution=dpi)
                img_bytes = io.BytesIO()
                img.original.save(img_bytes, format="PNG")
                images.append(base64.b64encode(img_bytes.getvalue()).decode())
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process PDF: {str(e)}")
    
    return JSONResponse({
        "images": images,
        "page_count": len(images),
        "format": "png",
        "dpi": dpi
    })

@app.post("/extract-text")
async def extract_text(file: UploadFile = File(...)):
    """Extract text from PDF using pdfplumber (fallback method)."""
    if not file.filename or not file.filename.lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Only PDF files are accepted")
    
    content = await file.read()
    pages_text = []
    
    try:
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            for page in pdf.pages:
                text = page.extract_text() or ""
                pages_text.append(text)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to extract text: {str(e)}")
    
    return JSONResponse({
        "pages": pages_text,
        "page_count": len(pages_text),
        "full_text": "\n\n".join(pages_text)
    })

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=3001)
