from fastapi import WebSocket
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from models import File as FileModel
from collections import defaultdict
from .FileManager import FileManager


class ConnectionManager:
    def __init__(self):
        # project_id: [[WebSocket, username]]
        self.project_connected_users: dict[UUID : list[list[WebSocket, str]]] = {}
        self.file_manager = FileManager()
        # file_id: usernames
        self.viewing_files: dict[str : list[str]] = defaultdict(lambda: [])

    async def connect(self, websocket: WebSocket, username: str, session: AsyncSession):
        """
        Accepts the WebSocket connection, retrieves user details from query parameters,
        and adds the connection to the active connections dictionary.
        """
        await websocket.accept()
        try:
            project_id = UUID(websocket.path_params.get("project_id"))
            if project_id not in self.project_connected_users:  # first connection
                self.project_connected_users[project_id] = [[websocket, username]]
                await self.file_manager.init_project_files(project_id, session)
                await self.send_project_files(project_id, websocket)
                await self.send_project_crdt(project_id, websocket)
            else:
                await self.send_project_files(project_id, websocket)
                await self.send_project_crdt(project_id, websocket)
                await self.broadcast(
                    project_id, {"type": "user-joined", "username": username}, username
                )
                self.project_connected_users[project_id].append([websocket, username])

            await self.broadcast(
                project_id,
                {
                    "type": "joined-users",
                    "usernames": [
                        user[1] for user in self.project_connected_users[project_id]
                    ],
                },
            )

        except ValueError:
            await websocket.close()
            return

    async def disconnect(self, websocket: WebSocket):
        """
        Removes a WebSocket connection from the active connections dictionary.
        """

        for project_id, li in self.project_connected_users.items():
            save_ws, save_username = None, None
            for ws, username in li:
                if ws == websocket:
                    save_ws = ws
                    save_username = username
                    await self.broadcast(
                        project_id,
                        {"type": "user-left", "username": username},
                        username,
                    )
            if all([save_ws, save_username]):
                li.remove([save_ws, save_username])
                if len(li) == 0:
                    del self.project_connected_users[project_id]
                break

    async def notify(self, websocket: WebSocket, message: dict):
        """
        Sends a message to a specific WebSocket connection.
        """
        await websocket.send_json(message)

    async def number_of_connected_users(self, project_id):
        return len(self.project_connected_users.get(project_id))

    async def send_project_files(self, project_id: UUID, websocket: WebSocket):
        message = {"type": "init-files", "files": []}
        files = self.file_manager.project_data.get(project_id)
        assert files is not None
        for file in files:
            message["files"].append(
                {
                    "name": file["name"],
                    "content": file["text"],
                }
            )

        await websocket.send_json(message)

    async def send_project_crdt(self, project_id: UUID, websocket: WebSocket):
        message = {"type": "crdt-init", "files": []}
        files = self.file_manager.project_data.get(project_id)
        if not files:
            await websocket.send_json(message)
            return
        for file in files:
            message["files"].append(
                {
                    "file_name": file.get("name"),
                    "changes": file.get("crdt_changes") or [],
                    "changes_format": file.get("crdt_format"),
                }
            )

        await websocket.send_json(message)

    async def broadcast(
        self, project_id: UUID, message: dict, sender=None, send_to_all=False
    ):
        """
        Sends a message to all WebSocket connections.
        """
        for ws, username in self.project_connected_users.get(project_id, [None, None]):
            if sender is not None and username == sender and not send_to_all:
                continue
            await ws.send_json(message)

    def __str__(self) -> str:
        result = "Connection manager:"
        for project_id, li in self.project_connected_users.items():
            result += f"project_id: {project_id}\n"
            for ws, username in li:
                result += f"- username: {username}\n"

        return result
