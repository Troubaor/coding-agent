import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import { join, extname, dirname } from 'path';
import { stat } from 'fs/promises';

interface FileNode {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
  modified?: Date;
}

const ALLOWED_ROOTS = [
  '/workspace',
  '/home/troubadorai/coding-agent',
  process.cwd(),
];

function isPathAllowed(requestedPath: string): boolean {
  const resolvedPath = join('/', requestedPath);
  return ALLOWED_ROOTS.some(root => resolvedPath.startsWith(root));
}

async function listDirectory(dirPath: string): Promise<FileNode[]> {
  try {
    const entries = await fs.readdir(dirPath);
    const nodes: FileNode[] = [];

    for (const entry of entries) {
      // Skip hidden files and common ignore patterns
      if (entry.startsWith('.') || entry === 'node_modules') {
        continue;
      }

      const fullPath = join(dirPath, entry);
      try {
        const stats = await stat(fullPath);
        
        nodes.push({
          name: entry,
          path: fullPath,
          isDirectory: stats.isDirectory(),
          size: stats.isDirectory() ? undefined : stats.size,
          modified: stats.mtime,
        });
      } catch (error) {
        // Skip files that can't be accessed
        console.warn(`Cannot access ${fullPath}:`, error);
      }
    }

    // Sort: directories first, then files, both alphabetically
    return nodes.sort((a, b) => {
      if (a.isDirectory && !b.isDirectory) return -1;
      if (!a.isDirectory && b.isDirectory) return 1;
      return a.name.localeCompare(b.name);
    });
  } catch (error) {
    throw new Error(`Cannot read directory ${dirPath}: ${error}`);
  }
}

async function readFile(filePath: string): Promise<string> {
  try {
    const stats = await stat(filePath);
    
    if (stats.isDirectory()) {
      throw new Error('Path is a directory, not a file');
    }

    // Check file size (limit to 1MB for safety)
    if (stats.size > 1024 * 1024) {
      throw new Error('File too large (max 1MB)');
    }

    // Check if it's a text file based on extension
    const ext = extname(filePath).toLowerCase();
    const textExtensions = [
      '.txt', '.md', '.js', '.ts', '.jsx', '.tsx', '.json', '.html', '.css',
      '.py', '.go', '.rs', '.java', '.cpp', '.c', '.h', '.sh', '.yml', '.yaml',
      '.xml', '.sql', '.php', '.rb', '.swift', '.kt', '.scala', '.clj', '.elm'
    ];

    if (!textExtensions.includes(ext) && ext !== '') {
      throw new Error('File type not supported for reading');
    }

    return await fs.readFile(filePath, 'utf-8');
  } catch (error) {
    throw new Error(`Cannot read file ${filePath}: ${error}`);
  }
}

async function writeFile(filePath: string, content: string): Promise<void> {
  try {
    // Ensure directory exists
    const dir = dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
    
    await fs.writeFile(filePath, content, 'utf-8');
  } catch (error) {
    throw new Error(`Cannot write file ${filePath}: ${error}`);
  }
}

async function createDirectory(dirPath: string): Promise<void> {
  try {
    await fs.mkdir(dirPath, { recursive: true });
  } catch (error) {
    throw new Error(`Cannot create directory ${dirPath}: ${error}`);
  }
}

async function deleteFileOrDirectory(targetPath: string): Promise<void> {
  try {
    const stats = await stat(targetPath);
    
    if (stats.isDirectory()) {
      await fs.rmdir(targetPath, { recursive: true });
    } else {
      await fs.unlink(targetPath);
    }
  } catch (error) {
    throw new Error(`Cannot delete ${targetPath}: ${error}`);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, path, content, newPath } = body;

    if (!path) {
      return NextResponse.json({
        success: false,
        error: 'Path is required',
      }, { status: 400 });
    }

    if (!isPathAllowed(path)) {
      return NextResponse.json({
        success: false,
        error: 'Access denied: Path not allowed',
      }, { status: 403 });
    }

    switch (action) {
      case 'list': {
        const files = await listDirectory(path);
        return NextResponse.json({
          success: true,
          files,
          path,
        });
      }

      case 'read': {
        const fileContent = await readFile(path);
        return NextResponse.json({
          success: true,
          content: fileContent,
          path,
        });
      }

      case 'write': {
        if (!content) {
          return NextResponse.json({
            success: false,
            error: 'Content is required for write operation',
          }, { status: 400 });
        }

        await writeFile(path, content);
        return NextResponse.json({
          success: true,
          message: 'File written successfully',
          path,
        });
      }

      case 'create_dir': {
        await createDirectory(path);
        return NextResponse.json({
          success: true,
          message: 'Directory created successfully',
          path,
        });
      }

      case 'delete': {
        await deleteFileOrDirectory(path);
        return NextResponse.json({
          success: true,
          message: 'File/directory deleted successfully',
          path,
        });
      }

      case 'move': {
        if (!newPath) {
          return NextResponse.json({
            success: false,
            error: 'New path is required for move operation',
          }, { status: 400 });
        }

        if (!isPathAllowed(newPath)) {
          return NextResponse.json({
            success: false,
            error: 'Access denied: New path not allowed',
          }, { status: 403 });
        }

        await fs.rename(path, newPath);
        return NextResponse.json({
          success: true,
          message: 'File/directory moved successfully',
          oldPath: path,
          newPath,
        });
      }

      default:
        return NextResponse.json({
          success: false,
          error: 'Unknown action',
        }, { status: 400 });
    }

  } catch (error) {
    console.error('File API error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const path = url.searchParams.get('path') || process.cwd();
  
  try {
    if (!isPathAllowed(path)) {
      return NextResponse.json({
        success: false,
        error: 'Access denied: Path not allowed',
      }, { status: 403 });
    }

    const files = await listDirectory(path);
    return NextResponse.json({
      success: true,
      files,
      path,
      allowedRoots: ALLOWED_ROOTS,
    });
  } catch (error) {
    console.error('File API error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}