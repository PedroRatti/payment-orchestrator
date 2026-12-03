import type { Request, Response } from 'express';

export function getHealth(_request: Request, response: Response): Response {
    return response.status(200).json({ status: 'ok' });
}