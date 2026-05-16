from fastapi.routing import APIRouter
from fastapi.responses import HTMLResponse
from fastapi import Request
from fastapi.templating import Jinja2Templates

templates = Jinja2Templates(directory="templates/browse-project")
router = APIRouter()


@router.get("/project/{project_id}/browse", response_class=HTMLResponse)
async def read_item(request: Request, project_id: str):
    return templates.TemplateResponse(request,
        "index.html", {"project_id": project_id}
    )
