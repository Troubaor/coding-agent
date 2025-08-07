'use client';

import { useState, useEffect } from 'react';
import { ChevronRightIcon, ChevronDownIcon, FolderIcon, DocumentIcon } from '@heroicons/react/24/outline';

interface FileNode {
  name: string;
  path: string;
  isDirectory: boolean;
  children?: FileNode[];
  isExpanded?: boolean;
  size?: number;
  modified?: Date;
}

interface FileExplorerProps {
  onFileSelect?: (path: string) => void;
  onFileOpen?: (path: string) => void;
  rootPath?: string;
}

export default function FileExplorer({ onFileSelect, onFileOpen, rootPath = '/workspace' }: FileExplorerProps) {
  const [fileTree, setFileTree] = useState<FileNode[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    loadFileTree();
  }, [rootPath]);

  const loadFileTree = async (path?: string) => {
    try {
      setLoading(true);
      setError('');
      
      const response = await fetch('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          action: 'list',
          path: path || rootPath
        })
      });

      const result = await response.json();
      
      if (result.success) {
        if (path) {
          // Update specific node
          updateFileTreeNode(result.files, path);
        } else {
          // Update root
          setFileTree(result.files);
        }
      } else {
        setError(result.error || 'Failed to load files');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const updateFileTreeNode = (newChildren: FileNode[], targetPath: string) => {
    const updateNode = (nodes: FileNode[]): FileNode[] => {
      return nodes.map(node => {
        if (node.path === targetPath) {
          return {
            ...node,
            children: newChildren,
            isExpanded: true
          };
        }
        if (node.children) {
          return {
            ...node,
            children: updateNode(node.children)
          };
        }
        return node;
      });
    };
    
    setFileTree(updateNode(fileTree));
  };

  const toggleDirectory = async (node: FileNode) => {
    if (!node.isDirectory) return;

    if (node.isExpanded) {
      // Collapse
      const collapseNode = (nodes: FileNode[]): FileNode[] => {
        return nodes.map(n => {
          if (n.path === node.path) {
            return { ...n, isExpanded: false };
          }
          if (n.children) {
            return { ...n, children: collapseNode(n.children) };
          }
          return n;
        });
      };
      setFileTree(collapseNode(fileTree));
    } else {
      // Expand - load children if not loaded
      if (!node.children || node.children.length === 0) {
        await loadFileTree(node.path);
      } else {
        const expandNode = (nodes: FileNode[]): FileNode[] => {
          return nodes.map(n => {
            if (n.path === node.path) {
              return { ...n, isExpanded: true };
            }
            if (n.children) {
              return { ...n, children: expandNode(n.children) };
            }
            return n;
          });
        };
        setFileTree(expandNode(fileTree));
      }
    }
  };

  const handleFileClick = (node: FileNode) => {
    setSelectedPath(node.path);
    onFileSelect?.(node.path);
    
    if (node.isDirectory) {
      toggleDirectory(node);
    } else {
      onFileOpen?.(node.path);
    }
  };

  const getFileIcon = (node: FileNode) => {
    if (node.isDirectory) {
      return <FolderIcon className="w-4 h-4 text-blue-400" />;
    }

    const ext = node.name.split('.').pop()?.toLowerCase();
    const iconClass = "w-4 h-4";
    
    switch (ext) {
      case 'js':
      case 'jsx':
        return <DocumentIcon className={`${iconClass} text-yellow-400`} />;
      case 'ts':
      case 'tsx':
        return <DocumentIcon className={`${iconClass} text-blue-500`} />;
      case 'json':
        return <DocumentIcon className={`${iconClass} text-green-400`} />;
      case 'md':
        return <DocumentIcon className={`${iconClass} text-gray-300`} />;
      case 'css':
        return <DocumentIcon className={`${iconClass} text-pink-400`} />;
      case 'html':
        return <DocumentIcon className={`${iconClass} text-orange-400`} />;
      case 'py':
        return <DocumentIcon className={`${iconClass} text-green-500`} />;
      case 'go':
        return <DocumentIcon className={`${iconClass} text-cyan-400`} />;
      default:
        return <DocumentIcon className={`${iconClass} text-gray-400`} />;
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const renderFileNode = (node: FileNode, depth = 0) => {
    const isSelected = selectedPath === node.path;
    const paddingLeft = depth * 12 + 8;

    return (
      <div key={node.path}>
        <div
          className={`flex items-center py-1 px-2 text-sm cursor-pointer hover:bg-[#2a2a2a] transition-colors ${
            isSelected ? 'bg-[#333] text-white' : 'text-gray-300'
          }`}
          style={{ paddingLeft }}
          onClick={() => handleFileClick(node)}
        >
          {node.isDirectory && (
            <span className="mr-1">
              {node.isExpanded ? (
                <ChevronDownIcon className="w-3 h-3" />
              ) : (
                <ChevronRightIcon className="w-3 h-3" />
              )}
            </span>
          )}
          
          <span className="mr-2">
            {getFileIcon(node)}
          </span>
          
          <span className="flex-1 truncate">
            {node.name}
          </span>
          
          {!node.isDirectory && node.size && (
            <span className="text-xs text-gray-500 ml-2">
              {formatFileSize(node.size)}
            </span>
          )}
        </div>
        
        {node.isDirectory && node.isExpanded && node.children && (
          <div>
            {node.children.map(child => renderFileNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col bg-[#1a1a1a] border-r border-[#2a2a2a]">
      <div className="p-3 border-b border-[#2a2a2a]">
        <h3 className="text-sm font-medium text-gray-200">File Explorer</h3>
        <div className="text-xs text-gray-400 mt-1">
          {rootPath}
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center p-4 text-gray-400">
            <div className="animate-spin text-lg">⚡</div>
            <span className="ml-2 text-sm">Loading files...</span>
          </div>
        ) : error ? (
          <div className="p-4 text-red-400 text-sm">
            <div className="font-medium">Error loading files:</div>
            <div className="mt-1">{error}</div>
            <button 
              onClick={() => loadFileTree()}
              className="mt-2 text-blue-400 hover:text-blue-300 underline"
            >
              Retry
            </button>
          </div>
        ) : fileTree.length === 0 ? (
          <div className="p-4 text-gray-400 text-sm">
            No files found in {rootPath}
          </div>
        ) : (
          <div className="py-2">
            {fileTree.map(node => renderFileNode(node))}
          </div>
        )}
      </div>
      
      <div className="border-t border-[#2a2a2a] p-2">
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span>{fileTree.length} items</span>
          <button 
            onClick={() => loadFileTree()}
            className="text-blue-400 hover:text-blue-300 transition-colors"
          >
            Refresh
          </button>
        </div>
      </div>
    </div>
  );
}