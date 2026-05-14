from apps._websocket_app.utils import has_access_to_project
from utils.ConnectionManager import ConnectionManager
from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession
from apps.auth_app.utils import validate_jwt
from fastapi import APIRouter
from fastapi import Depends
from db import get_session
from uuid import UUID
import json


router = APIRouter()
manager = ConnectionManager()


@router.websocket("/ws/join-project/{project_id}")
async def websocket_endpoint(
    project_id: UUID, websocket: WebSocket, session: AsyncSession = Depends(get_session)
):
    token = websocket.query_params.get("token")
    username = validate_jwt(token)
    has_access, access = await has_access_to_project(
        project_id, token, session, websocket
    )
    if not has_access:
        return
    await manager.connect(websocket, username, session)
    try:
        await manager.notify(websocket, {"type": "access", "role": access})
        while True:
            obj = await websocket.receive_text()
            try:
                obj = json.loads(obj)
            except json.JSONDecodeError as e:
                continue
            type = obj.get("type", "")
            if access == "view":
                await manager.notify(websocket, {"type": "access-denied"})
                continue
            if type == "file-update":
                message, send_to_all = await manager.file_manager.handle_file_update(
                    project_id, websocket, obj, username
                )
                await manager.broadcast(
                    project_id,
                    message,
                    username,
                    send_to_all
                )

            elif type == "crdt-change":
                file_name = obj.get("file_name")
                changes = obj.get("changes") or []
                changes_format = obj.get("changes_format")
                if file_name:
                    manager.file_manager.append_crdt_changes(
                        project_id, file_name, changes, changes_format
                    )
                await manager.broadcast(project_id, obj, username)

            elif type == "crdt-init":
                for file in obj.get("files") or []:
                    file_name = file.get("file_name")
                    changes = file.get("changes") or []
                    changes_format = file.get("changes_format")
                    if not file_name:
                        continue
                    manager.file_manager.set_crdt_changes_if_empty(
                        project_id, file_name, changes, changes_format
                    )

            elif type == "file-rename":
                await manager.file_manager.handle_file_rename(
                    project_id, websocket, obj, username
                )
            elif type == "file-delete":
                await manager.file_manager.handle_file_delete(
                    project_id, websocket, obj, username
                )
                await manager.broadcast(project_id, obj)

            elif type == "file-create":
                await manager.file_manager.handle_file_create(
                    project_id, websocket, obj, username
                )
                await manager.broadcast(project_id, obj)

            elif type == "save-project":
                await manager.file_manager.handle_save(project_id, session)

    except WebSocketDisconnect:
        await manager.disconnect(websocket)
